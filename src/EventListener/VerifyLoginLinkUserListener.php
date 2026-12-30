<?php

declare(strict_types=1);

namespace App\EventListener;

use App\Entity\User;
use App\Model\User\Command\VerifyUser;
use App\Model\User\Exception\UserAlreadyVerified;
use Doctrine\Persistence\ManagerRegistry;
use Prooph\EventStore\Exception\ConcurrencyException;
use Psr\Log\LoggerInterface;
use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\Messenger\MessageBusInterface;
use Symfony\Component\Security\Http\Authenticator\LoginLinkAuthenticator;
use Symfony\Component\Security\Http\Event\CheckPassportEvent;

/**
 * Opening a login link proves the email it was sent to is the user's, the same as resetting their password.
 * UserChecker::checkPostAuth(), which refuses unverified users, runs after this.
 */
readonly class VerifyLoginLinkUserListener
{
    public function __construct(
        private MessageBusInterface $commandBus,
        private ManagerRegistry $doctrine,
        private LoggerInterface $logger,
    ) {
    }

    #[AsEventListener(CheckPassportEvent::class)]
    public function verifyUser(CheckPassportEvent $event): void
    {
        if (!$event->getAuthenticator() instanceof LoginLinkAuthenticator) {
            return;
        }

        $user = $event->getPassport()->getUser();

        if (!$user instanceof User || !$user->active() || $user->verified()) {
            return;
        }

        $exception = null;
        try {
            $this->commandBus->dispatch(
                VerifyUser::now($user->userId()),
            );
        } catch (UserAlreadyVerified|ConcurrencyException $exception) {
            // the link was opened twice at once, eg double clicked: UserChecker checks the refreshed user
        }

        $this->doctrine->getManagerForClass(User::class)->refresh($user);

        if (null !== $exception && !$user->verified()) {
            $this->logger->error('A user with a valid login link was refused, as they couldn\'t be verified.', [
                'userId'    => $user->userId()->toString(),
                'exception' => $exception,
            ]);
        }
    }
}
