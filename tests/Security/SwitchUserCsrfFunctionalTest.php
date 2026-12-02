<?php

declare(strict_types=1);

namespace App\Tests\Security;

use App\Entity\User;
use App\Model\User\Role;
use App\Security\UserProvider;
use App\Tests\UsesFaker;
use Composer\InstalledVersions;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\Messenger\Envelope;
use Symfony\Component\Messenger\MessageBusInterface;
use Xm\SymfonyBundle\Util\Json;

/**
 * Symfony 8.2 can CSRF protect switching user (a POST-only switch_user path with enable_csrf),
 * like logout. Skipped before 8.2, so once the starter's on 8.2 this fails until switch_user
 * is protected & the impersonate & exit links in the Vue apps are changed to POST the token.
 */
class SwitchUserCsrfFunctionalTest extends WebTestCase
{
    use UsesFaker;

    private KernelBrowser $client;

    #[\Override]
    protected function setUp(): void
    {
        if (version_compare((string) InstalledVersions::getVersion('symfony/security-bundle'), '8.2', '<')) {
            $this->markTestSkipped('switch_user can only be CSRF protected from Symfony 8.2');
        }

        $this->client = self::createClient();
        // keeps the mocked services set in the container between requests
        $this->client->disableReboot();
    }

    public function testSwitchUserByGetIsRejected(): void
    {
        $superAdmin = $this->user(Role::ROLE_SUPER_ADMIN);
        $target = $this->user(Role::ROLE_USER);

        // the firewall refreshes the user from the read model on each request
        $userProvider = \Mockery::mock(UserProvider::class);
        $userProvider->shouldReceive('refreshUser')->andReturnUsing(static fn (User $user): User => $user);
        $userProvider->shouldReceive('loadUserByIdentifier')->andReturn($target);
        $userProvider->shouldReceive('supportsClass')->andReturnTrue();
        self::getContainer()->set(UserProvider::class, $userProvider);

        // ImpersonationListener records the start of impersonating
        $commandBus = \Mockery::mock(MessageBusInterface::class);
        $commandBus->shouldReceive('dispatch')->andReturnUsing(static fn (object $message): Envelope => new Envelope($message));
        self::getContainer()->set('messenger.bus.commands', $commandBus);

        $this->client->loginUser($superAdmin);

        $this->client->request(
            Request::METHOD_GET,
            '/switch-user/redirect?_switch_user='.urlencode((string) $target->email()),
            server: ['HTTP_SEC_FETCH_SITE' => 'same-origin'],
        );

        $this->assertSame($superAdmin->userId()->toString(), $this->signedInUserId());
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

    private function signedInUserId(): ?string
    {
        $this->client->request(Request::METHOD_GET, '/session-info');

        return Json::decode($this->client->getResponse()->getContent())['userId'];
    }
}
