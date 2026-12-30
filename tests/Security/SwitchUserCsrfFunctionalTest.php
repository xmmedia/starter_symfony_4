<?php

declare(strict_types=1);

namespace App\Tests\Security;

use App\Entity\User;
use App\Model\User\Role;
use App\Security\UserProvider;
use App\Tests\UsesFaker;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Messenger\Envelope;
use Symfony\Component\Messenger\MessageBusInterface;
use Xm\SymfonyBundle\Util\Json;

/**
 * Switching user is a POST-only route with a stateless CSRF token, so another site can't start or
 * stop impersonating (see switch_user in security.yaml).
 */
class SwitchUserCsrfFunctionalTest extends WebTestCase
{
    use UsesFaker;

    private const string PATH = '/switch-user';
    private const string REDIRECT_PATH = '/switch-user/redirect';
    // framework.csrf_protection.cookie_name: as the token, it's validated on the origin alone
    private const string TOKEN = 'csrf-token';

    private KernelBrowser $client;
    private User $superAdmin;
    private User $target;

    #[\Override]
    protected function setUp(): void
    {
        $this->client = self::createClient();
        // keeps the mocked services set in the container between requests
        $this->client->disableReboot();

        $this->superAdmin = $this->user(Role::ROLE_SUPER_ADMIN);
        $this->target = $this->user(Role::ROLE_USER);

        // the firewall refreshes the user from the read model on each request
        $userProvider = \Mockery::mock(UserProvider::class);
        $userProvider->shouldReceive('refreshUser')->andReturnUsing(static fn (User $user): User => $user);
        $userProvider->shouldReceive('loadUserByIdentifier')->andReturn($this->target);
        $userProvider->shouldReceive('supportsClass')->andReturnTrue();
        self::getContainer()->set(UserProvider::class, $userProvider);

        // ImpersonationListener records the start & end of impersonating
        $commandBus = \Mockery::mock(MessageBusInterface::class);
        $commandBus->shouldReceive('dispatch')->andReturnUsing(static fn (object $message): Envelope => new Envelope($message));
        self::getContainer()->set('messenger.bus.commands', $commandBus);

        $this->client->loginUser($this->superAdmin);
    }

    public function testStartAndExit(): void
    {
        $this->switchUser((string) $this->target->email());

        $this->assertResponseRedirects(self::REDIRECT_PATH);
        $this->assertSignedInAs($this->target);

        $targetPath = self::REDIRECT_PATH.'?userId='.$this->target->userId();
        $this->switchUser('_exit', ['_target_path' => $targetPath]);

        $this->assertResponseRedirects('http://localhost'.$targetPath);
        $this->assertSignedInAs($this->superAdmin);
    }

    public function testCrossSiteIsRejected(): void
    {
        $this->switchUser((string) $this->target->email(), fetchSite: 'cross-site');

        $this->assertResponseStatusCodeSame(Response::HTTP_FORBIDDEN);
        $this->assertSignedInAs($this->superAdmin);
    }

    public function testCrossSiteExitIsRejected(): void
    {
        $this->switchUser((string) $this->target->email());
        $this->switchUser('_exit', fetchSite: 'cross-site');

        $this->assertResponseStatusCodeSame(Response::HTTP_FORBIDDEN);
        $this->assertSignedInAs($this->target);
    }

    public function testMissingTokenIsRejected(): void
    {
        $this->switchUser((string) $this->target->email(), ['_csrf_token' => null]);

        $this->assertResponseStatusCodeSame(Response::HTTP_FORBIDDEN);
        $this->assertSignedInAs($this->superAdmin);
    }

    public static function getPathProvider(): \Generator
    {
        yield 'the switch path' => [self::PATH];
        yield 'the redirect after switching' => [self::REDIRECT_PATH];
        yield 'any other page' => ['/'];
    }

    #[DataProvider('getPathProvider')]
    public function testGetIsIgnored(string $path): void
    {
        $this->client->request(
            Request::METHOD_GET,
            $path,
            ['_switch_user' => (string) $this->target->email(), '_csrf_token' => self::TOKEN],
            server: ['HTTP_SEC_FETCH_SITE' => 'same-origin'],
        );

        $this->assertSignedInAs($this->superAdmin);
    }

    /**
     * @param array<string, string|null> $fields
     */
    private function switchUser(string $username, array $fields = [], string $fetchSite = 'same-origin'): void
    {
        $this->client->request(
            Request::METHOD_POST,
            self::PATH,
            array_filter([...['_switch_user' => $username, '_csrf_token' => self::TOKEN], ...$fields]),
            server: ['HTTP_SEC_FETCH_SITE' => $fetchSite],
        );
    }

    private function assertSignedInAs(User $user): void
    {
        $this->client->request(Request::METHOD_GET, '/session-info');

        $this->assertSame(
            $user->userId()->toString(),
            Json::decode($this->client->getResponse()->getContent())['userId'],
        );
    }

    private function user(Role $role): User
    {
        $user = new User();
        $reflection = new \ReflectionClass(User::class);
        $reflection->getProperty('userId')->setValue($user, $this->faker()->userId()->uuid());
        $reflection->getProperty('email')->setValue($user, $this->faker()->email());
        $reflection->getProperty('active')->setValue($user, true);
        $reflection->getProperty('verified')->setValue($user, true);
        $reflection->getProperty('roles')->setValue($user, [$role->value]);

        return $user;
    }
}
