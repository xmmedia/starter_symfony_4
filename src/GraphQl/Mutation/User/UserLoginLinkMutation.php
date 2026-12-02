<?php

declare(strict_types=1);

namespace App\GraphQl\Mutation\User;

use App\Model\User\Command\SendLoginLink;
use App\Projection\User\UserFinder;
use App\Security\Security;
use Overblog\GraphQLBundle\Definition\Argument;
use Overblog\GraphQLBundle\Definition\Resolver\MutationInterface;
use Symfony\Component\Messenger\MessageBusInterface;
use Xm\SymfonyBundle\Infrastructure\GraphQl\Error\NotFoundError;
use Xm\SymfonyBundle\Model\Email;

final readonly class UserLoginLinkMutation implements MutationInterface
{
    public function __construct(
        private MessageBusInterface $commandBus,
        private UserFinder $userFinder,
        private Security $security,
        private bool $testing = false,
    ) {
    }

    /**
     * @return array{success: bool}
     */
    public function __invoke(Argument $args): array
    {
        if ($this->security->isGranted('IS_AUTHENTICATED_REMEMBERED')) {
            throw new NotFoundError('Logged in users cannot request a login link');
        }

        if (!$this->testing) {
            // @codeCoverageIgnoreStart
            sleep(random_int(0, 3));
            // @codeCoverageIgnoreEnd
        }

        $user = $this->userFinder->findOneByEmail(Email::fromString(mb_strtolower($args['email'])));

        // don't let them know if the user exists
        if (!$user || !$user->active()) {
            return [
                'success' => true,
            ];
        }

        $this->commandBus->dispatch(
            SendLoginLink::now($user->userId(), $user->email()),
        );

        return [
            'success' => true,
        ];
    }
}
