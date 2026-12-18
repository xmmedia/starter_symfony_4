<?php

declare(strict_types=1);

namespace App\ProcessManager;

use App\Model\User\Event\AdminChangedPassword;
use App\Model\User\Event\ChangedPassword;
use Xm\SymfonyBundle\Security\CurrentPasswordChecker;

/**
 * Starts the user's count of wrong current passwords again when their password changes, so a user who used up their
 * tries & then reset it by email (or had an admin change it) isn't refused with the new one.
 */
final readonly class CurrentPasswordLimitProcessManager
{
    public function __construct(private CurrentPasswordChecker $currentPasswordChecker)
    {
    }

    public function __invoke(ChangedPassword|AdminChangedPassword $event): void
    {
        $this->currentPasswordChecker->reset($event->userId());
    }
}
