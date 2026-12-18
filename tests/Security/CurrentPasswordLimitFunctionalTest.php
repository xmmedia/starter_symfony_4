<?php

declare(strict_types=1);

namespace App\Tests\Security;

use App\Entity\User;
use App\Entity\UserCredential;
use App\Model\User\Role;
use App\Security\UserProvider;
use App\Tests\UsesFaker;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\BrowserKit\Cookie;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\Lock\LockFactory;
use Symfony\Component\Messenger\Envelope;
use Symfony\Component\Messenger\MessageBusInterface;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;
use Symfony\Component\RateLimiter\RateLimiterFactory;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;
use Symfony\Component\Security\Csrf\SameOriginCsrfTokenManager;
use Xm\SymfonyBundle\Util\Json;

/**
 * Everything that checks a signed in user's current password shares xm/symfony-bundle's limit on wrong ones
 * (xm_symfony.password_check), so guesses can't be spread across them.
 */
class CurrentPasswordLimitFunctionalTest extends WebTestCase
{
    use UsesFaker;

    private KernelBrowser $client;
    /** @var list<object> */
    private array $dispatched = [];

    #[\Override]
    protected function setUp(): void
    {
        $this->client = self::createClient();
        // keeps the mocked services set in the container between requests
        $this->client->disableReboot();

        $commandBus = \Mockery::mock(MessageBusInterface::class);
        $commandBus->shouldReceive('dispatch')
            ->andReturnUsing(function (object $command): Envelope {
                $this->dispatched[] = $command;

                return new Envelope($command);
            });
        self::getContainer()->set('messenger.bus.commands', $commandBus);
    }

    /**
     * @return iterable<string, array{0: string, 1?: array<string, string>}> the operation, taking the password as $p,
     *                                                                       & its other variables' faker formatters
     */
    public static function operationProvider(): iterable
    {
        yield 'ChangePassword' => [
            'mutation ($p: String!, $new: String!) '
                .'{ ChangePassword(user: { currentPassword: $p, newPassword: $new }) { success } }',
            ['new' => 'password'],
        ];
        yield 'UserPasswordValid' => ['query ($p: String!) { UserPasswordValid(password: $p) { valid } }'];
    }

    /**
     * @param array<string, string> $formatters
     */
    #[DataProvider('operationProvider')]
    public function testAWrongPasswordIsCounted(string $operation, array $formatters = []): void
    {
        $user = $this->login();

        // the test user has no password, so any is wrong
        $result = $this->query($operation, $this->variables($formatters));

        $this->assertNotSame('TOO_MANY_REQUESTS', $result['errors'][0]['extensions']['code'] ?? null);
        $this->assertSame(9, $this->limiter()->create($user->userId()->toString())->consume(0)->getRemainingTokens());
        $this->assertSame([], $this->dispatched);
    }

    /**
     * @param array<string, string> $formatters
     */
    #[DataProvider('operationProvider')]
    public function testThePasswordIsntCheckedOnceTheLimitsUsedUp(string $operation, array $formatters = []): void
    {
        $user = $this->login();
        $this->limiter()->create($user->userId()->toString())->consume(10);

        $result = $this->query($operation, $this->variables($formatters));

        $this->assertSame('TOO_MANY_REQUESTS', $result['errors'][0]['extensions']['code'] ?? null);
        $this->assertStringStartsWith(
            'Too many incorrect passwords, please try again in ',
            $result['errors'][0]['message'],
        );
        $this->assertGreaterThan(0, $result['errors'][0]['extensions']['retryAfter'] ?? 0);
        $this->assertSame([], $this->dispatched);
    }

    public function testTheRightPasswordStartsTheCountAgain(): void
    {
        $password = $this->faker()->password();
        $user = $this->login($password);
        $this->limiter()->create($user->userId()->toString())->consume(9);

        $result = $this->query(
            'query ($p: String!) { UserPasswordValid(password: $p) { valid } }',
            ['p' => $password],
        );

        $this->assertTrue($result['data']['UserPasswordValid']['valid']);
        $this->assertSame(10, $this->limiter()->create($user->userId()->toString())->consume(0)->getRemainingTokens());
    }

    public function testTheLimitIsLocked(): void
    {
        // without the lock, requests sent at the same time all read the same count & get through
        $this->assertInstanceOf(
            LockFactory::class,
            new \ReflectionProperty(RateLimiterFactory::class, 'lockFactory')->getValue($this->limiter()),
        );
    }

    /**
     * @param array<string, string> $formatters
     *
     * @return array<string, string>
     */
    private function variables(array $formatters): array
    {
        $variables = ['p' => $this->faker()->password()];
        foreach ($formatters as $name => $formatter) {
            $variables[$name] = $this->faker()->{$formatter}();
        }

        return $variables;
    }

    private function limiter(): RateLimiterFactoryInterface
    {
        return self::getContainer()->get('limiter.password_check');
    }

    /**
     * @param string|null $password the user's password (hashed here), or none
     */
    private function login(#[\SensitiveParameter] ?string $password = null): User
    {
        $user = new User();
        $reflection = new \ReflectionClass(User::class);
        $reflection->getProperty('userId')->setValue($user, $this->faker()->userId()->uuid());
        $reflection->getProperty('email')->setValue($user, $this->faker()->email());
        $reflection->getProperty('active')->setValue($user, true);
        $reflection->getProperty('verified')->setValue($user, true);
        $reflection->getProperty('roles')->setValue($user, [Role::ROLE_USER->value]);
        if (null !== $password) {
            $credential = new UserCredential();
            new \ReflectionClass(UserCredential::class)->getProperty('password')->setValue(
                $credential,
                self::getContainer()->get(UserPasswordHasherInterface::class)->hashPassword($user, $password),
            );
            $reflection->getProperty('credential')->setValue($user, $credential);
        }

        // the firewall refreshes the user from the read model on each request
        $userProvider = \Mockery::mock(UserProvider::class);
        $userProvider->shouldReceive('refreshUser')->andReturn($user);
        $userProvider->shouldReceive('supportsClass')->andReturnTrue();
        self::getContainer()->set(UserProvider::class, $userProvider);

        $this->client->loginUser($user);

        return $user;
    }

    /**
     * @param array<string, mixed> $variables
     *
     * @return array<string, mixed>
     */
    private function query(string $query, array $variables): array
    {
        // a token & cookie like csrfToken() in csrf.js makes
        $token = base64_encode(random_bytes(intdiv(SameOriginCsrfTokenManager::TOKEN_MIN_LENGTH, 4) * 3));
        $this->client->getCookieJar()->set(new Cookie('csrf-token_'.$token, 'csrf-token', null, '/', 'localhost'));

        $this->client->request(
            Request::METHOD_POST,
            '/graphql',
            server: [
                'CONTENT_TYPE'    => 'application/json',
                'HTTP_ORIGIN'     => 'http://localhost',
                'HTTP_CSRF_TOKEN' => $token,
            ],
            content: Json::encode(['query' => $query, 'variables' => $variables]),
        );

        return Json::decode($this->client->getResponse()->getContent());
    }
}
