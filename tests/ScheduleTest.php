<?php

declare(strict_types=1);

namespace App\Tests;

use App\Schedule;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;

class ScheduleTest extends KernelTestCase
{
    public function testStateIsKeptAndOnlyTheLastMissedRunIsRun(): void
    {
        $schedule = self::getContainer()->get(Schedule::class)->getSchedule();

        $this->assertNotNull($schedule->getState());
        $this->assertTrue($schedule->shouldProcessOnlyLastMissedRun());
    }
}
