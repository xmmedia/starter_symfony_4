<?php

declare(strict_types=1);

namespace App\Messenger;

use Symfony\Component\Messenger\Envelope;
use Symfony\Component\Messenger\Middleware\MiddlewareInterface;
use Symfony\Component\Messenger\Middleware\StackInterface;
use Xm\SymfonyBundle\EventSourcing\AggregateChanged;
use Xm\SymfonyBundle\Infrastructure\Service\ProjectionRunner;

class RunProjectionMiddleware implements MiddlewareInterface
{
    private const string AUTH = 'auth_projection';
    private const string AUTH_LOG = 'auth_log_projection';
    private const string USER = 'user_projection';

    private bool $paused = false;

    /**
     * Event namespace to projections.
     *
     * @var array<string, string[]>
     */
    private array $namespaceToProjection = [
        'App\Model\Auth\Event' => [
            self::AUTH,
            self::AUTH_LOG,
        ],
        'App\Model\User\Event' => [
            self::USER,
        ],
    ];

    public function __construct(private readonly ProjectionRunner $projectionRunner)
    {
    }

    #[\Override]
    public function handle(Envelope $envelope, StackInterface $stack): Envelope
    {
        if ($this->paused) {
            return $stack->next()->handle($envelope, $stack);
        }

        $message = $envelope->getMessage();

        if ($message instanceof AggregateChanged) {
            if ($projectionNames = $this->getProjectionName($message)) {
                foreach ($projectionNames as $projectionName) {
                    $this->projectionRunner->run($projectionName);
                }
            }
        }

        return $stack->next()->handle($envelope, $stack);
    }

    public function pause(): void
    {
        $this->paused = true;
    }

    public function resume(): void
    {
        $this->paused = false;
    }

    /**
     * @return string[]
     */
    private function getProjectionName(AggregateChanged $message): array
    {
        $class = new \ReflectionClass($message);

        if (!$class->inNamespace()) {
            return [];
        }

        if (!\array_key_exists($class->getNamespaceName(), $this->namespaceToProjection)) {
            return [];
        }

        return $this->namespaceToProjection[$class->getNamespaceName()];
    }
}
