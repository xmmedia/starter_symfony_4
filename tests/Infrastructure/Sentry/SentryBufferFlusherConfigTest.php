<?php

declare(strict_types=1);

namespace App\Tests\Infrastructure\Sentry;

use App\Tests\BaseTestCase;
use Sentry\SentryBundle\EventListener\BufferFlusher;
use Symfony\Component\Yaml\Yaml;

/**
 * Handlers that hold errors back have to be flushed before Sentry's scope ends, or the errors are sent without the
 * request, user & tags.
 */
class SentryBufferFlusherConfigTest extends BaseTestCase
{
    public function testFlushesEveryHandlerThatHoldsErrorsBack(): void
    {
        $buffering = array_keys(array_filter(
            $this->prodConfig('monolog')['monolog']['handlers'],
            static fn (array $handler): bool => \in_array($handler['type'], ['buffer', 'deduplication'], true),
        ));

        $this->assertNotEmpty($buffering);

        $flusher = $this->prodConfig('sentry')['services'][BufferFlusher::class];

        $this->assertSame(['kernel.event_subscriber'], $flusher['tags']);
        $this->assertEqualsCanonicalizing(
            array_map(static fn (string $name): string => '@monolog.handler.'.$name, $buffering),
            $flusher['arguments'][0],
        );
    }

    /**
     * @return array<string, mixed>
     */
    private function prodConfig(string $package): array
    {
        return Yaml::parseFile(
            \dirname(__DIR__, 3).'/config/packages/'.$package.'.yaml',
            Yaml::PARSE_CONSTANT,
        )['when@prod'];
    }
}
