<?php

declare(strict_types=1);

namespace App\Tests\EventListener;

use App\Entity\User;
use App\EventListener\LoginLoggerListener;
use App\Model\Auth\Command\UserLoggedInSuccessfully;
use App\Model\Auth\Command\UserLoginFailed;
use App\Tests\BaseTestCase;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\RequestStack;
use Symfony\Component\Messenger\Envelope;
use Symfony\Component\Messenger\MessageBusInterface;
use Symfony\Component\RateLimiter\RateLimiterFactory;
use Symfony\Component\RateLimiter\Storage\InMemoryStorage;
use Symfony\Component\Security\Core\Authentication\Token\TokenInterface;
use Symfony\Component\Security\Core\Exception\AuthenticationException;
use Symfony\Component\Security\Core\Exception\TooManyLoginAttemptsAuthenticationException;
use Symfony\Component\Security\Core\Exception\UserNotFoundException;
use Symfony\Component\Security\Http\Authenticator\AuthenticatorInterface;
use Symfony\Component\Security\Http\Authenticator\Passport\Passport;
use Symfony\Component\Security\Http\Event\InteractiveLoginEvent;
use Symfony\Component\Security\Http\Event\LoginFailureEvent;
use Xm\SymfonyBundle\Infrastructure\Service\RequestInfoProvider;
use Xm\SymfonyBundle\Model\Email;

class LoginLoggerListenerTest extends BaseTestCase
{
    use EventListenerAttributeTrait;

    public function testListensTo(): void
    {
        $this->assertSame(
            InteractiveLoginEvent::class,
            $this->eventListenerAttribute(LoginLoggerListener::class, 'loginSuccess')->event,
        );
        $this->assertSame(
            LoginFailureEvent::class,
            $this->eventListenerAttribute(LoginLoggerListener::class, 'loginFailure')->event,
        );
    }

    public function testSuccessfulLogin(): void
    {
        $faker = $this->faker();

        $commandBus = \Mockery::mock(MessageBusInterface::class);
        $commandBus->shouldReceive('dispatch')
            ->once()
            ->with(\Mockery::on(
                static fn (UserLoggedInSuccessfully $command): bool => str_repeat('a', 500) === $command->userAgent(),
            ))
            ->andReturn(new Envelope(new \stdClass()));

        $request = Request::create(
            '',
            Request::METHOD_GET,
            [],
            [],
            [],
            [
                'REMOTE_ADDR'     => $faker->ipv4(),
                'HTTP_USER_AGENT' => str_repeat('a', 501),
            ],
        );
        $request->attributes->set('_route', $faker->slug());

        $user = \Mockery::mock(User::class);
        $user->shouldReceive('userId')
            ->once()
            ->andReturn($faker->userId());
        $user->shouldReceive('email')
            ->once()
            ->andReturn(Email::fromString('test@example.com'));

        $token = \Mockery::mock(TokenInterface::class);
        $token->shouldReceive('getUser')
            ->andReturn($user);

        $event = new InteractiveLoginEvent($request, $token);

        $listener = new LoginLoggerListener($commandBus, $this->requestInfoProvider($request), $this->limiterFactory());

        $listener->loginSuccess($event);
    }

    public function testFailedLogin(): void
    {
        $email = $this->faker()->email();

        $this->assertFailedLoginEmail($email, ['_username' => $email]);
    }

    public function testFailedLoginLongEmailIsCut(): void
    {
        $this->assertFailedLoginEmail(str_repeat('é', 254), ['_username' => str_repeat('é', 4096)]);
    }

    public function testFailedLoginLongUserAgentIsCut(): void
    {
        $commandBus = \Mockery::mock(MessageBusInterface::class);
        $commandBus->shouldReceive('dispatch')
            ->once()
            ->with(\Mockery::on(
                static fn (UserLoginFailed $command): bool => str_repeat('a', 500) === $command->userAgent(),
            ))
            ->andReturn(new Envelope(new \stdClass()));

        $request = Request::create('/login', Request::METHOD_POST, server: ['HTTP_USER_AGENT' => str_repeat('a', 501)]);
        $request->attributes->set('_route', 'app_login');

        $event = new LoginFailureEvent(
            new AuthenticationException(),
            \Mockery::mock(AuthenticatorInterface::class),
            $request,
            null,
            'main',
        );

        new LoginLoggerListener($commandBus, $this->requestInfoProvider($request), $this->limiterFactory())->loginFailure($event);
    }

    public function testFailedLoginNoEmail(): void
    {
        $this->assertFailedLoginEmail(null, []);
    }

    /**
     * @param array<string, string> $formData
     */
    private function assertFailedLoginEmail(?string $expected, array $formData): void
    {
        $faker = $this->faker();

        $commandBus = \Mockery::mock(MessageBusInterface::class);
        $commandBus->shouldReceive('dispatch')
            ->once()
            ->with(\Mockery::on(
                // the email entered in the login form
                static fn (UserLoginFailed $command): bool => $expected === $command->email(),
            ))
            ->andReturn(new Envelope(new \stdClass()));

        $request = Request::create(
            '/login',
            Request::METHOD_POST,
            [...$formData, '_password' => $faker->password()],
            [],
            [],
            [
                'REMOTE_ADDR'     => $faker->ipv4(),
                'HTTP_USER_AGENT' => $faker->userAgent(),
            ],
        );
        $request->attributes->set('_route', $faker->slug());

        $authenticator = \Mockery::mock(AuthenticatorInterface::class);

        $event = new LoginFailureEvent(
            new AuthenticationException(),
            $authenticator,
            $request,
            null,
            'main',
        );

        $listener = new LoginLoggerListener($commandBus, $this->requestInfoProvider($request), $this->limiterFactory());

        $listener->loginFailure($event);
    }

    public function testFailedLoginsPastTheThrottleAreAllLogged(): void
    {
        $this->assertLoggedCount(
            8,
            array_fill(0, 8, [new AuthenticationException('Bad credentials.'), $this->passport(), '10.0.0.1']),
        );
    }

    public function testBlockedLoginsAreLimitedPerIp(): void
    {
        $blocked = new TooManyLoginAttemptsAuthenticationException(15);

        $messages = $this->assertLoggedCount(6, [
            ...array_fill(0, 8, [$blocked, $this->passport(), '10.0.0.1']),
            [$blocked, $this->passport(), '10.0.0.2'],
        ]);

        $this->assertSame('Too many failed login attempts, please try again in 15 minutes.', $messages[0]);
    }

    public function testLoginsFailedBeforeTheThrottleShareTheLimit(): void
    {
        $this->assertLoggedCount(5, [
            ...array_fill(0, 4, [new AuthenticationException('Blank.'), null, '10.0.0.1']),
            ...array_fill(
                0,
                4,
                [new TooManyLoginAttemptsAuthenticationException(15), $this->passport(), '10.0.0.1'],
            ),
        ]);
    }

    /**
     * @param list<array{AuthenticationException, Passport|null, string}> $failures
     *
     * @return list<string|null> the messages logged
     */
    private function assertLoggedCount(int $expected, array $failures): array
    {
        $messages = [];
        $commandBus = \Mockery::mock(MessageBusInterface::class);
        $commandBus->shouldReceive('dispatch')
            ->andReturnUsing(static function (UserLoginFailed $command) use (&$messages): Envelope {
                $messages[] = $command->exceptionMessage();

                return new Envelope($command);
            });

        $listener = new LoginLoggerListener(
            $commandBus,
            new RequestInfoProvider(new RequestStack()),
            $this->limiterFactory(),
        );

        foreach ($failures as [$exception, $passport, $ip]) {
            $request = Request::create('/login', Request::METHOD_POST, server: ['REMOTE_ADDR' => $ip]);
            $request->attributes->set('_route', 'app_login');

            $listener->loginFailure(
                new LoginFailureEvent(
                    $exception,
                    \Mockery::mock(AuthenticatorInterface::class),
                    $request,
                    null,
                    'main',
                    $passport,
                ),
            );
        }

        $this->assertCount($expected, $messages);

        return $messages;
    }

    private function passport(): Passport
    {
        $passport = \Mockery::mock(Passport::class);
        $passport->shouldReceive('getUser')
            ->andThrow(new UserNotFoundException());
        $passport->shouldReceive('getBadge')->andReturnNull();

        return $passport;
    }

    private function requestInfoProvider(Request $request): RequestInfoProvider
    {
        return new RequestInfoProvider(new RequestStack([$request]));
    }

    private function limiterFactory(): RateLimiterFactory
    {
        return new RateLimiterFactory(
            ['id' => 'test', 'policy' => 'fixed_window', 'limit' => 5, 'interval' => '15 minutes'],
            new InMemoryStorage(),
        );
    }
}
