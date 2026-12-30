<?php

declare(strict_types=1);

namespace App\Tests\EventListener;

use App\Entity\User;
use App\EventListener\VerifyLoginLinkUserListener;
use App\Model\User\Command\VerifyUser;
use App\Model\User\Exception\InvalidUserActiveStatus;
use App\Model\User\Exception\UserAlreadyVerified;
use App\Tests\BaseTestCase;
use Doctrine\Persistence\ManagerRegistry;
use Doctrine\Persistence\ObjectManager;
use Mockery\MockInterface;
use PHPUnit\Framework\Attributes\DataProvider;
use Prooph\EventStore\Exception\ConcurrencyException;
use Psr\Log\LoggerInterface;
use Psr\Log\NullLogger;
use Symfony\Component\Messenger\Envelope;
use Symfony\Component\Messenger\MessageBusInterface;
use Symfony\Component\Security\Http\Authentication\AuthenticationFailureHandlerInterface;
use Symfony\Component\Security\Http\Authentication\AuthenticationSuccessHandlerInterface;
use Symfony\Component\Security\Http\Authenticator\AuthenticatorInterface;
use Symfony\Component\Security\Http\Authenticator\LoginLinkAuthenticator;
use Symfony\Component\Security\Http\Authenticator\Passport\Badge\UserBadge;
use Symfony\Component\Security\Http\Authenticator\Passport\SelfValidatingPassport;
use Symfony\Component\Security\Http\Event\CheckPassportEvent;
use Symfony\Component\Security\Http\HttpUtils;
use Symfony\Component\Security\Http\LoginLink\LoginLinkHandlerInterface;

/**
 * Signing in with a login link is covered by LoginLinkFunctionalTest.
 */
class VerifyLoginLinkUserListenerTest extends BaseTestCase
{
    public function testOtherAuthenticatorDoesntVerify(): void
    {
        $commandBus = \Mockery::mock(MessageBusInterface::class);
        $commandBus->shouldNotReceive('dispatch');

        new VerifyLoginLinkUserListener(
            $commandBus,
            \Mockery::mock(ManagerRegistry::class),
            new NullLogger(),
        )->verifyUser(
            $this->event(\Mockery::mock(AuthenticatorInterface::class), $this->unverifiedUser()),
        );
    }

    public static function verifiedByAnotherRequestProvider(): \Generator
    {
        yield 'no' => [null];
        yield 'before the user is loaded' => [UserAlreadyVerified::triedToVerify(self::faker()->userId())];
        yield 'before the user is saved' => [new ConcurrencyException()];
    }

    #[DataProvider('verifiedByAnotherRequestProvider')]
    public function testRefreshesTheUserAfterVerifying(?\Throwable $exception): void
    {
        $user = $this->unverifiedUser();

        $commandBus = \Mockery::mock(MessageBusInterface::class);
        $dispatch = $commandBus->shouldReceive('dispatch')
            ->once()
            ->globally()
            ->ordered()
            ->with(\Mockery::type(VerifyUser::class));
        if (null === $exception) {
            $dispatch->andReturn(new Envelope(new \stdClass()));
        } else {
            $dispatch->andThrow($exception);
        }

        $manager = \Mockery::mock(ObjectManager::class);
        $manager->shouldReceive('refresh')
            ->once()
            ->globally()
            ->ordered()
            ->with($user)
            ->andReturnUsing(static function (User&MockInterface $user): void {
                $user->shouldReceive('verified')->andReturnTrue();
            });
        $doctrine = \Mockery::mock(ManagerRegistry::class);
        $doctrine->shouldReceive('getManagerForClass')
            ->with(User::class)
            ->andReturn($manager);

        $logger = \Mockery::mock(LoggerInterface::class);
        $logger->shouldNotReceive('error');

        new VerifyLoginLinkUserListener($commandBus, $doctrine, $logger)->verifyUser(
            $this->event($this->loginLinkAuthenticator(), $user),
        );
    }

    public static function notVerifiedProvider(): \Generator
    {
        yield 'the read model is behind' => [UserAlreadyVerified::triedToVerify(self::faker()->userId())];
        yield 'the user was changed by something else' => [new ConcurrencyException()];
    }

    #[DataProvider('notVerifiedProvider')]
    public function testLogsWhenTheUserIsStillUnverified(\Throwable $exception): void
    {
        $user = $this->unverifiedUser();

        $commandBus = \Mockery::mock(MessageBusInterface::class);
        $commandBus->shouldReceive('dispatch')->once()->andThrow($exception);

        $doctrine = \Mockery::mock(ManagerRegistry::class);
        $doctrine->shouldReceive('getManagerForClass->refresh')->once()->with($user);

        $logger = \Mockery::mock(LoggerInterface::class);
        $logger->shouldReceive('error')
            ->once()
            ->with(
                \Mockery::type('string'),
                ['userId' => $user->userId()->toString(), 'exception' => $exception],
            );

        new VerifyLoginLinkUserListener($commandBus, $doctrine, $logger)->verifyUser(
            $this->event($this->loginLinkAuthenticator(), $user),
        );
    }

    public function testOtherExceptionsArentCaught(): void
    {
        $user = $this->unverifiedUser();
        $exception = InvalidUserActiveStatus::triedToVerifyAnInactiveUser($user->userId());

        $commandBus = \Mockery::mock(MessageBusInterface::class);
        $commandBus->shouldReceive('dispatch')->once()->andThrow($exception);

        $this->expectExceptionObject($exception);

        new VerifyLoginLinkUserListener(
            $commandBus,
            \Mockery::mock(ManagerRegistry::class),
            new NullLogger(),
        )->verifyUser(
            $this->event($this->loginLinkAuthenticator(), $user),
        );
    }

    private function event(AuthenticatorInterface $authenticator, User $user): CheckPassportEvent
    {
        return new CheckPassportEvent(
            $authenticator,
            new SelfValidatingPassport(new UserBadge($this->faker()->email(), static fn (): User => $user)),
        );
    }

    private function loginLinkAuthenticator(): LoginLinkAuthenticator
    {
        return new LoginLinkAuthenticator(
            \Mockery::mock(LoginLinkHandlerInterface::class),
            new HttpUtils(),
            \Mockery::mock(AuthenticationSuccessHandlerInterface::class),
            \Mockery::mock(AuthenticationFailureHandlerInterface::class),
            [],
        );
    }

    private function unverifiedUser(): User&MockInterface
    {
        $user = \Mockery::mock(User::class);
        $user->shouldReceive('active')->andReturnTrue();
        $user->shouldReceive('verified')->andReturnFalse()->byDefault();
        $user->shouldReceive('userId')->andReturn($this->faker()->userId());

        return $user;
    }
}
