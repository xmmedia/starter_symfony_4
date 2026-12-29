<?php

declare(strict_types=1);

namespace App\Tests\Security;

use App\Entity\User;
use App\Entity\UserCredential;
use App\Model\User\Role;
use App\Security\UserProvider;
use App\Tests\UsesFaker;
use PHPUnit\Framework\Attributes\DataProvider;
use Ramsey\Uuid\Uuid;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\Messenger\Envelope;
use Symfony\Component\Messenger\MessageBusInterface;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;
use Symfony\Component\Security\Core\Exception\BadCredentialsException;
use Symfony\Component\Security\Csrf\CsrfTokenManagerInterface;
use Symfony\Component\Security\Http\SecurityRequestAttributes;
use Xm\SymfonyBundle\Util\Json;

/**
 * A user added without a password (eg invited) has no credential, so they can't sign in with any password.
 */
class LoginWithoutPasswordFunctionalTest extends WebTestCase
{
    use UsesFaker;

    private const string PASSWORD = 'correct-horse-battery-staple';

    private KernelBrowser $client;

    #[\Override]
    protected function setUp(): void
    {
        $this->client = self::createClient();
        // keeps the stubbed services between requests
        $this->client->disableReboot();

        // LoginLoggerListener logs each sign-in
        $commandBus = $this->createStub(MessageBusInterface::class);
        $commandBus->method('dispatch')
            ->willReturnCallback(static fn (object $message): Envelope => new Envelope($message));
        self::getContainer()->set('messenger.bus.commands', $commandBus);

        // the limiter state is cached, so it'd otherwise carry over between tests
        self::getContainer()->get('cache.rate_limiter')->clear();
    }

    public static function passwordProvider(): \Generator
    {
        yield 'a password' => [self::PASSWORD];
        yield 'empty' => [''];
        yield 'a space' => [' '];
        yield 'null as a string' => ['null'];
        yield 'zero' => ['0'];
        yield 'a NUL byte' => ["\0"];
        yield 'not sent' => [null];
    }

    #[DataProvider('passwordProvider')]
    public function testCantSignInWithoutACredential(?string $password): void
    {
        $user = $this->user();
        $this->assertNull($user->getPassword());

        $this->login($user, $password);

        $this->assertInstanceOf(
            BadCredentialsException::class,
            $this->client->getRequest()->getSession()->get(SecurityRequestAttributes::AUTHENTICATION_ERROR),
        );
        $this->assertNull($this->client->getCookieJar()->get('REMEMBERME'));
        $this->assertNull($this->signedInUserId());
    }

    /**
     * The same user with a credential can, so it's only the missing one that stops them above.
     */
    public function testCanSignInWithACredential(): void
    {
        $user = $this->user();
        $credential = new UserCredential();
        $credential->upgradePassword(
            self::getContainer()->get(UserPasswordHasherInterface::class)->hashPassword($user, self::PASSWORD),
        );
        new \ReflectionClass(User::class)->getProperty('credential')->setValue($user, $credential);

        $this->login($user, self::PASSWORD);

        $this->assertSame($user->userId()->toString(), $this->signedInUserId());
    }

    /**
     * Active & verified, so nothing else stops them signing in.
     */
    private function user(): User
    {
        $user = new User();
        $reflection = new \ReflectionClass(User::class);
        $reflection->getProperty('userId')->setValue($user, Uuid::uuid4());
        $reflection->getProperty('email')->setValue($user, $this->faker()->email());
        $reflection->getProperty('active')->setValue($user, true);
        $reflection->getProperty('verified')->setValue($user, true);
        $reflection->getProperty('roles')->setValue($user, [Role::ROLE_ADMIN->value]);

        return $user;
    }

    private function login(User $user, ?string $password): void
    {
        $userProvider = $this->createStub(UserProvider::class);
        $userProvider->method('loadUserByIdentifier')->willReturn($user);
        $userProvider->method('refreshUser')->willReturn($user);
        $userProvider->method('supportsClass')->willReturn(true);
        self::getContainer()->set(UserProvider::class, $userProvider);

        $data = [
            '_username'    => $user->email()->toString(),
            '_remember_me' => 'on',
            // stateless: validated on the origin, see framework.csrf_protection
            '_csrf_token'  => self::getContainer()->get(CsrfTokenManagerInterface::class)
                ->getToken('authenticate')
                ->getValue(),
        ];
        if (null !== $password) {
            $data['_password'] = $password;
        }

        $this->client->request(Request::METHOD_POST, '/login', $data, [], ['HTTP_ORIGIN' => 'http://localhost']);

        $this->assertResponseRedirects();
    }

    private function signedInUserId(): ?string
    {
        $this->client->request(Request::METHOD_GET, '/session-info');

        return Json::decode($this->client->getResponse()->getContent())['userId'];
    }
}
