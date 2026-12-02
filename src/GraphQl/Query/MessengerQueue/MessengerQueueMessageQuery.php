<?php

declare(strict_types=1);

namespace App\GraphQl\Query\MessengerQueue;

use App\Projection\MessengerQueue\MessengerQueueMessageFinder;
use Overblog\GraphQLBundle\Definition\Resolver\QueryInterface;

/**
 * @phpstan-import-type MessengerQueueMessage from MessengerQueueMessageFinder
 */
final readonly class MessengerQueueMessageQuery implements QueryInterface
{
    public function __construct(private MessengerQueueMessageFinder $finder)
    {
    }

    /**
     * @return MessengerQueueMessage|null
     */
    public function __invoke(int $id): ?array
    {
        return $this->finder->find($id);
    }
}
