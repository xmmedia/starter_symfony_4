<?php

declare(strict_types=1);

namespace App\Tests\Messenger;

use Symfony\Bundle\FrameworkBundle\Console\Application;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;
use Symfony\Component\Console\Tester\CommandTester;
use Symfony\Component\Finder\Finder;

/**
 * Handlers & process managers are registered by the file name patterns in services.yaml, so one that doesn't match is
 * never called. The event bus allows events without a handler, so nothing else would say so.
 */
class MessageHandlersTest extends KernelTestCase
{
    public function testCommandHandlersAreOnlyOnTheCommandBus(): void
    {
        $this->assertOnlyOnBus(
            'messenger.bus.commands',
            'messenger.bus.events',
            Finder::create()->files()->in(self::srcDir().'/Model')->path('/(^|\/)Handler\//')->name('*.php'),
        );
    }

    public function testProcessManagersAreOnlyOnTheEventBus(): void
    {
        $this->assertOnlyOnBus(
            'messenger.bus.events',
            'messenger.bus.commands',
            Finder::create()->files()->in(self::srcDir().'/ProcessManager')->name('*.php'),
        );
    }

    private function assertOnlyOnBus(string $bus, string $otherBus, Finder $files): void
    {
        $classes = [];
        foreach ($files as $file) {
            $class = 'App'.str_replace([self::srcDir(), '/', '.php'], ['', '\\', ''], $file->getPathname());

            // eg a trait the handlers share
            if (new \ReflectionClass($class)->isInstantiable()) {
                $classes[] = $class;
            }
        }

        $this->assertNotEmpty($classes);
        $this->assertSame([], array_values(array_diff($classes, $this->handlers($bus))), 'Not on '.$bus);
        $this->assertSame([], array_values(array_intersect($classes, $this->handlers($otherBus))), 'On '.$otherBus);
    }

    /**
     * @return list<string>
     */
    private function handlers(string $bus): array
    {
        $tester = new CommandTester(new Application(self::bootKernel())->find('debug:messenger'));
        $tester->execute(['bus' => $bus]);

        preg_match_all('/handled by ([\w\\\\]+)/', $tester->getDisplay(), $matches);

        return $matches[1];
    }

    private static function srcDir(): string
    {
        return \dirname(__DIR__, 2).'/src';
    }
}
