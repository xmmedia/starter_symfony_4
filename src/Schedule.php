<?php

declare(strict_types=1);

namespace App;

use Symfony\Component\Cache\Adapter\FilesystemAdapter;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\Scheduler\Attribute\AsSchedule;
use Symfony\Component\Scheduler\Schedule as SymfonySchedule;
use Symfony\Component\Scheduler\ScheduleProviderInterface;

/**
 * The default schedule, run by the scheduler worker (messenger:consume scheduler_default). Jobs are added to it with
 * #[AsCronTask] or #[AsPeriodicTask] on their command. Each run's logged to var/log/scheduler.<job>.log
 * (xm/symfony-bundle's ScheduledJobLogListener).
 *
 * The state is kept in the shared var/ (the cache dir is per release), so a run missed while no worker was running,
 * eg during a deploy, is run (once) when the next worker starts.
 */
#[AsSchedule]
final readonly class Schedule implements ScheduleProviderInterface
{
    public function __construct(
        #[Autowire('%kernel.project_dir%/var/scheduler')]
        private string $stateDir,
    ) {
    }

    #[\Override]
    public function getSchedule(): SymfonySchedule
    {
        return new SymfonySchedule()
            ->stateful(new FilesystemAdapter('', 0, $this->stateDir))
            ->processOnlyLastMissedRun(true);
    }
}
