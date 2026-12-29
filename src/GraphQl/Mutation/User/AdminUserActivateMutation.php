<?php

declare(strict_types=1);

namespace App\GraphQl\Mutation\User;

use App\Model\User\Command\ActivateUserByAdmin;
use App\Model\User\Command\DeactivateUserByAdmin;
use App\Model\User\UserId;
use Overblog\GraphQLBundle\Definition\Argument;
use Overblog\GraphQLBundle\Definition\Resolver\MutationInterface;
use Symfony\Component\Messenger\MessageBusInterface;
use Xm\SymfonyBundle\Infrastructure\GraphQl\Error\UserInputError;

final readonly class AdminUserActivateMutation implements MutationInterface
{
    public function __construct(private MessageBusInterface $commandBus)
    {
    }

    /**
     * @return array{userId: UserId}
     */
    public function __invoke(Argument $args): array
    {
        $userId = $args['user']['userId'];
        $action = strtolower($args['user']['action']);

        $command = match ($action) {
            'activate'   => ActivateUserByAdmin::class,
            'deactivate' => DeactivateUserByAdmin::class,
            default      => throw new UserInputError(\sprintf('The "%s" action is invalid.', $action)),
        };

        $this->commandBus->dispatch($command::now($userId));

        return [
            'userId' => $userId,
        ];
    }
}
