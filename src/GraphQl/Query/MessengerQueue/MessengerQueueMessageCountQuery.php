<?php

declare(strict_types=1);

namespace App\GraphQl\Query\MessengerQueue;

use App\Projection\MessengerQueue\MessengerQueueMessageFilters;
use App\Projection\MessengerQueue\MessengerQueueMessageFinder;
use Overblog\GraphQLBundle\Definition\Resolver\QueryInterface;

final readonly class MessengerQueueMessageCountQuery implements QueryInterface
{
    public function __construct(private MessengerQueueMessageFinder $finder)
    {
    }

    /**
     * @param array<string, mixed>|null $filters
     */
    public function __invoke(?array $filters): int
    {
        return $this->finder->countByFilters(MessengerQueueMessageFilters::fromArray($filters));
    }
}
