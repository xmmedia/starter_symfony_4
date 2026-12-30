<?php

declare(strict_types=1);

namespace App\Tests\Security;

use App\Entity\User;
use App\Model\Auth\Command\UserLoggedInSuccessfully;
use App\Model\Auth\Command\UserLoginFailed;
use App\Model\User\Command\VerifyUser;
use App\Model\User\Exception\UserAlreadyVerified;
use App\Model\User\Role;
use App\Security\UserProvider;
use App\Tests\UsesFaker;
use Doctrine\Bundle\DoctrineBundle\Registry;
use Doctrine\Persistence\ObjectManager;
use PHPUnit\Framework\Attributes\DataProvider;
use Prooph\EventStore\Exception\ConcurrencyException;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\Messenger\Envelope;
use Symfony\Component\Messenger\MessageBusInterface;
use Symfony\Component\Security\Core\Exception\BadCredentialsException;
use Symfony\Component\Security\Http\SecurityRequestAttributes;
use Xm\SymfonyBundle\Util\Json;

/**
 * Opening the link that was emailed proves the email's theirs, so it also verifies the user
 * (VerifyLoginLinkUserListener).
 */
class LoginLinkFunctionalTest extends WebTestCase
{
    use UsesFaker;

    // login_throttling's & login_link's in security.yaml
    private const int MAX_ATTEMPTS = 10;
    private const int MAX_USES = 3;

    private KernelBrowser $client;

    /** @var list<object> */
    private array $commands = [];

    private ?\Throwable $verifyException = null;

    #[\Override]
    protected function setUp(): void
    {
        $this->client = self::createClient();
        // keeps the stubbed services between requests
        $this->client->disableReboot();

        $commandBus = $this->createStub(MessageBusInterface::class);
        $commandBus->method('dispatch')->willReturnCallback(
            function (object $message): Envelope {
                $this->commands[] = $message;

                if ($message instanceof VerifyUser && null !== $this->verifyException) {
                    throw $this->verifyException;
                }

                return new Envelope($message);
            },
        );
        self::getContainer()->set('messenger.bus.commands', $commandBus);

        // the limiter state is cached, so it'd otherwise carry over between tests
        self::getContainer()->get('cache.rate_limiter')->clear();
    }

    public function testVerifiesAnUnverifiedUser(): void
    {
        $user = $this->user(true, false);

        $this->openLink($user);

        $this->assertDispatched([VerifyUser::class, UserLoggedInSuccessfully::class]);
        $this->assertSame($user->userId()->toString(), $this->signedInUserId());
    }

    public static function verifiedByAnotherRequestProvider(): \Generator
    {
        yield 'before the user is loaded' => [
            UserAlreadyVerified::triedToVerify(self::faker()->userId()),
        ];
        yield 'before the user is saved' => [new ConcurrencyException()];
    }

    /**
     * Eg the link's double clicked, or a mail scanner opens it at the same time.
     */
    #[DataProvider('verifiedByAnotherRequestProvider')]
    public function testVerifiedByAnotherRequest(\Throwable $exception): void
    {
        $user = $this->user(true, false);
        $this->verifyException = $exception;

        $this->openLink($user);

        $this->assertDispatched([VerifyUser::class, UserLoggedInSuccessfully::class]);
        $this->assertSame($user->userId()->toString(), $this->signedInUserId());
    }

    public function testVerifiedUser(): void
    {
        $user = $this->user(true, true);

        $this->openLink($user);

        $this->assertDispatched([UserLoggedInSuccessfully::class]);
        $this->assertSame($user->userId()->toString(), $this->signedInUserId());
    }

    public function testTamperedLink(): void
    {
        $user = $this->user(true, false);

        $this->openLink($user, ['hash' => $this->faker()->sha256()]);

        $this->assertDispatched([UserLoginFailed::class]);
        $this->assertSame($user->email()->toString(), $this->commands[0]->email());
        $this->assertNull($this->commands[0]->userId());
        $this->assertNull($this->signedInUserId());
    }

    public function testThrottledDoesntUseTheLink(): void
    {
        $user = $this->user(true, true);
        $url = $this->loginLink($user);

        for ($i = 0; $i < self::MAX_ATTEMPTS; ++$i) {
            $this->openUrl($url, ['hash' => $this->faker()->sha256()]);
        }

        $this->commands = [];
        for ($i = 0; $i < self::MAX_USES; ++$i) {
            $this->openUrl($url);
        }

        $this->assertDispatched(array_fill(0, self::MAX_USES, UserLoginFailed::class));
        $this->assertStringContainsString('Too many failed login attempts', $this->commands[0]->exceptionMessage());
        $this->assertSame($user->email()->toString(), $this->commands[0]->email());
        $this->assertNull($this->commands[0]->userId());

        self::getContainer()->get('cache.rate_limiter')->clear();
        $this->openUrl($url);

        $this->assertSame($user->userId()->toString(), $this->signedInUserId());
    }

    public static function inactiveUserProvider(): \Generator
    {
        yield 'deactivated after the link was sent' => [true];
        yield 'never verified' => [false];
    }

    #[DataProvider('inactiveUserProvider')]
    public function testInactiveUser(bool $verified): void
    {
        $this->openLink($this->user(false, $verified));

        $this->assertDispatched([UserLoginFailed::class]);
        $this->assertInstanceOf(
            BadCredentialsException::class,
            $this->client->getRequest()->getSession()->get(SecurityRequestAttributes::AUTHENTICATION_ERROR),
        );
        $this->assertNull($this->signedInUserId());
    }

    /**
     * @param array<string, string> $params replace the link's
     */
    private function openLink(User $user, array $params = []): void
    {
        $this->openUrl($this->loginLink($user), $params);
    }

    private function loginLink(User $user): string
    {
        $userProvider = $this->createStub(UserProvider::class);
        $userProvider->method('loadUserByIdentifier')->willReturn($user);
        $userProvider->method('refreshUser')->willReturn($user);
        $userProvider->method('supportsClass')->willReturn(true);
        self::getContainer()->set(UserProvider::class, $userProvider);

        // the projection has run by the time the user's refreshed
        $manager = $this->createStub(ObjectManager::class);
        $manager->method('refresh')->willReturnCallback(
            static function (User $user): void {
                new \ReflectionClass(User::class)->getProperty('verified')->setValue($user, true);
            },
        );
        $doctrine = $this->createStub(Registry::class);
        $doctrine->method('getManagerForClass')->willReturn($manager);
        self::getContainer()->set('doctrine', $doctrine);

        return self::getContainer()->get('security.authenticator.login_link_handler.main')
            ->createLoginLink($user)
            ->getUrl();
    }

    /**
     * @param array<string, string> $params replace the link's
     */
    private function openUrl(string $url, array $params = []): void
    {
        parse_str(parse_url($url, \PHP_URL_QUERY), $query);

        $this->client->request(Request::METHOD_GET, parse_url($url, \PHP_URL_PATH), [...$query, ...$params]);

        $this->assertResponseRedirects();
    }

    /**
     * @param list<class-string> $expected
     */
    private function assertDispatched(array $expected): void
    {
        $this->assertSame($expected, array_map(get_class(...), $this->commands));
    }

    private function signedInUserId(): ?string
    {
        $this->client->request(Request::METHOD_GET, '/session-info');

        return Json::decode($this->client->getResponse()->getContent())['userId'];
    }

    private function user(bool $active, bool $verified): User
    {
        $user = new User();
        $reflection = new \ReflectionClass(User::class);
        $reflection->getProperty('userId')->setValue($user, $this->faker()->userId()->uuid());
        $reflection->getProperty('email')->setValue($user, $this->faker()->email());
        $reflection->getProperty('active')->setValue($user, $active);
        $reflection->getProperty('verified')->setValue($user, $verified);
        $reflection->getProperty('roles')->setValue($user, [Role::ROLE_USER->value]);

        return $user;
    }
}
