<?php

declare(strict_types=1);

namespace App\ProcessManager;

use App\Model\User\Command\SendProfileUpdatedNotification;
use App\Model\User\Event\UserUpdatedProfile;
use App\Model\User\UserList;
use Carbon\CarbonImmutable;
use Symfony\Component\Messenger\MessageBusInterface;
use Xm\SymfonyBundle\EventSourcing\AggregateChanged;

final readonly class UserUpdatedProfileProcessManager
{
    public function __construct(private UserList $userRepo, private MessageBusInterface $commandBus)
    {
    }

    public function __invoke(UserUpdatedProfile $event): void
    {
        $events = $this->userRepo->getEvents($event->userId(), UserUpdatedProfile::class);

        $previousUpdate = array_find(
            array_reverse(iterator_to_array($events)),
            static fn (AggregateChanged $previousEvent): bool => $previousEvent->uuid()->toString()
                !== $event->uuid()->toString(),
        );

        // don't send the email if the previous update was less than an hour ago
        if ($previousUpdate) {
            if (CarbonImmutable::instance($previousUpdate->createdAt())->diffInHours($event->createdAt()) < 1) {
                return;
            }
        }

        $this->commandBus->dispatch(
            SendProfileUpdatedNotification::now($event->userId()),
        );
    }
}
