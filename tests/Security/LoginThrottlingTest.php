<?php

declare(strict_types=1);

namespace App\Tests\Security;

use App\Security\UserProvider;
use App\Tests\UsesFaker;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\Messenger\Envelope;
use Symfony\Component\Messenger\MessageBusInterface;
use Symfony\Component\Security\Core\Exception\AuthenticationException;
use Symfony\Component\Security\Core\Exception\TooManyLoginAttemptsAuthenticationException;
use Symfony\Component\Security\Core\Exception\UserNotFoundException;
use Symfony\Component\Security\Csrf\CsrfTokenManagerInterface;
use Symfony\Component\Security\Http\SecurityRequestAttributes;
use Symfony\Contracts\Translation\TranslatorInterface;

/**
 * form_login is throttled by security.firewalls.main.login_throttling.
 */
class LoginThrottlingTest extends WebTestCase
{
    use UsesFaker;

    private const int MAX_ATTEMPTS = 10;

    private const int MAX_UNTHROTTLED_LOGGED = 5;

    private KernelBrowser $client;

    /** @var list<object> */
    private array $commands = [];

    #[\Override]
    protected function setUp(): void
    {
        $this->client = self::createClient();
        // keep the stubbed services between requests
        $this->client->disableReboot();

        $userProvider = $this->createStub(UserProvider::class);
        $userProvider->method('loadUserByIdentifier')->willThrowException(new UserNotFoundException());
        self::getContainer()->set(UserProvider::class, $userProvider);

        // LoginLoggerListener logs each failure
        $commandBus = $this->createStub(MessageBusInterface::class);
        $commandBus->method('dispatch')->willReturnCallback(
            function (object $message): Envelope {
                $this->commands[] = $message;

                return new Envelope($message);
            },
        );
        self::getContainer()->set('messenger.bus.commands', $commandBus);

        // the limiter state is cached, so it'd otherwise carry over between runs
        self::getContainer()->get('cache.rate_limiter')->clear();
    }

    public function testThrottledAfterMaxFailedAttempts(): void
    {
        $email = $this->faker()->email();

        for ($i = 0; $i < self::MAX_ATTEMPTS; ++$i) {
            $this->assertNotInstanceOf(TooManyLoginAttemptsAuthenticationException::class, $this->login($email));
        }

        $error = $this->login($email);

        $this->assertInstanceOf(TooManyLoginAttemptsAuthenticationException::class, $error);
        // the limiter rounds the retry time up to the second, so a 15 minute wait is usually shown as 16
        $this->assertMatchesRegularExpression(
            '/^Too many failed login attempts, please try again in 1[56] minutes\.$/',
            self::getContainer()->get(TranslatorInterface::class)->trans(
                $error->getMessageKey(),
                $error->getMessageData(),
                'security',
            ),
        );
    }

    public function testOtherEmailNotThrottled(): void
    {
        $email = $this->faker()->unique()->email();

        for ($i = 0; $i <= self::MAX_ATTEMPTS; ++$i) {
            $this->login($email);
        }

        $this->assertNotInstanceOf(
            TooManyLoginAttemptsAuthenticationException::class,
            $this->login($this->faker()->unique()->email()),
        );
    }

    public function testOnlyTheFirstBlockedAttemptsAreLogged(): void
    {
        $email = $this->faker()->email();

        for ($i = 0; $i < self::MAX_ATTEMPTS + self::MAX_UNTHROTTLED_LOGGED + 3; ++$i) {
            $this->login($email);
        }

        $this->assertCount(self::MAX_ATTEMPTS + self::MAX_UNTHROTTLED_LOGGED, $this->commands);
    }

    public function testOnlyTheFirstBlankPasswordsAreLogged(): void
    {
        for ($i = 0; $i < self::MAX_UNTHROTTLED_LOGGED + 3; ++$i) {
            $this->login($this->faker()->email(), '');
        }

        $this->assertCount(self::MAX_UNTHROTTLED_LOGGED, $this->commands);
    }

    /**
     * @phpstan-impure
     */
    private function login(string $email, ?string $password = null): ?AuthenticationException
    {
        $this->client->request(
            Request::METHOD_POST,
            '/login',
            [
                '_username'   => $email,
                '_password'   => $password ?? $this->faker()->password(),
                // stateless: validated on the origin, see framework.csrf_protection
                '_csrf_token' => self::getContainer()->get(CsrfTokenManagerInterface::class)
                    ->getToken('authenticate')
                    ->getValue(),
            ],
            [],
            ['HTTP_ORIGIN' => 'http://localhost'],
        );

        $this->assertResponseRedirects();

        return $this->client->getRequest()
            ->getSession()
            ->get(SecurityRequestAttributes::AUTHENTICATION_ERROR);
    }
}
