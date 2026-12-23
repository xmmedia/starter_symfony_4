<?php

declare(strict_types=1);

namespace App\EventListener;

use App\Entity\User;
use App\Model\Auth\AuthId;
use App\Model\Auth\Command\UserLoggedInSuccessfully;
use App\Model\Auth\Command\UserLoginFailed;
use App\Projection\AuthLog\AuthLogReadModel;
use Ramsey\Uuid\Uuid;
use Symfony\Component\DependencyInjection\Attribute\Target;
use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\Messenger\MessageBusInterface;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;
use Symfony\Component\Security\Core\Exception\AuthenticationException;
use Symfony\Component\Security\Core\Exception\TooManyLoginAttemptsAuthenticationException;
use Symfony\Component\Security\Core\Exception\UserNotFoundException;
use Symfony\Component\Security\Http\Event\InteractiveLoginEvent;
use Symfony\Component\Security\Http\Event\LoginFailureEvent;
use Xm\SymfonyBundle\Infrastructure\Service\RequestInfoProvider;

readonly class LoginLoggerListener
{
    public function __construct(
        private MessageBusInterface $commandBus,
        private RequestInfoProvider $requestInfoProvider,
        #[Target('unthrottled_login_log')]
        private RateLimiterFactoryInterface $unthrottledLoginLogLimiter,
    ) {
    }

    /**
     * Logs the successful login.
     */
    #[AsEventListener(InteractiveLoginEvent::class)]
    public function loginSuccess(InteractiveLoginEvent $event): void
    {
        $user = $event->getAuthenticationToken()->getUser();
        if (!$user instanceof User) {
            return;
        }

        $authId = AuthId::fromUuid(Uuid::uuid4());
        $request = $event->getRequest();

        $this->commandBus->dispatch(
            UserLoggedInSuccessfully::now(
                $authId,
                $user->userId(),
                $user->email(),
                $this->requestInfoProvider->userAgent(),
                $request->getClientIp(),
                $request->attributes->get('_route'),
            ),
        );
    }

    /**
     * Logs a failed login.
     */
    #[AsEventListener(LoginFailureEvent::class)]
    public function loginFailure(LoginFailureEvent $event): void
    {
        if (!$this->shouldLogFailure($event)) {
            return;
        }

        try {
            $user = $event->getPassport()?->getUser();
            $userId = $user instanceof User ? $user->userId() : null;
        } catch (UserNotFoundException) {
        }

        $authId = AuthId::fromUuid(Uuid::uuid4());
        $request = $event->getRequest();
        // whatever was entered, so it may not be an email & can be any length
        $email = $request->request->get('_username');

        $this->commandBus->dispatch(
            UserLoginFailed::now(
                $authId,
                null === $email ? null : mb_substr($email, 0, AuthLogReadModel::EMAIL_MAX_LENGTH),
                $userId ?? null,
                $this->requestInfoProvider->userAgent(),
                $request->getClientIp(),
                $this->failureMessage($event->getException()),
                $request->attributes->get('_route'),
            ),
        );
    }

    /**
     * Login throttling limits how many sign-ins are attempted, not how many fail: the ones it blocks fail too, & the ones
     * that fail before it's checked (no passport, eg a blank password) are never blocked. Only the first few of those are
     * logged per IP, so they can't fill the database. Not per email, as each made up email would have its own limit.
     */
    private function shouldLogFailure(LoginFailureEvent $event): bool
    {
        if (null !== $event->getPassport()
            && !$event->getException() instanceof TooManyLoginAttemptsAuthenticationException
        ) {
            return true;
        }

        return $this->unthrottledLoginLogLimiter
            ->create($event->getRequest()->getClientIp())
            ->consume()
            ->isAccepted();
    }

    /**
     * Some exceptions (eg the login throttling one) only have the message shown to the user.
     */
    private function failureMessage(AuthenticationException $exception): string
    {
        return $exception->getMessage() ?: strtr($exception->getMessageKey(), $exception->getMessageData());
    }
}
