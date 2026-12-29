<?php

declare(strict_types=1);

namespace App\GraphQl\Mutation\User;

use App\GraphQl\Error\PasswordNotAllowedError;
use App\Infrastructure\Service\UserPasswordStore;
use App\Model\User\Command\AdminAddUser;
use App\Model\User\Name;
use App\Model\User\Role;
use App\Model\User\UserData;
use App\Model\User\UserId;
use App\Security\PasswordHasher;
use App\Security\RoleAssignment;
use App\Util\Assert;
use Overblog\GraphQLBundle\Definition\Argument;
use Overblog\GraphQLBundle\Definition\Resolver\MutationInterface;
use Symfony\Component\Messenger\MessageBusInterface;
use Symfony\Contracts\HttpClient\HttpClientInterface;
use Xm\SymfonyBundle\Infrastructure\GraphQl\Error\ForbiddenError;
use Xm\SymfonyBundle\Model\Email;
use Xm\SymfonyBundle\Util\PasswordStrengthInterface;

final readonly class AdminUserAddMutation implements MutationInterface
{
    public function __construct(
        private MessageBusInterface $commandBus,
        private PasswordHasher $passwordHasher,
        private UserPasswordStore $passwordStore,
        private RoleAssignment $roleAssignment,
        private ?PasswordStrengthInterface $passwordStrength = null,
        private ?HttpClientInterface $pwnedHttpClient = null,
    ) {
    }

    /**
     * @return array{userId: UserId, email: Email, active: bool}
     */
    public function __invoke(#[\SensitiveParameter] Argument $args): array
    {
        $userId = $args['user']['userId'];
        $email = Email::fromString($args['user']['email']);
        $role = $args['user']['role'];
        if (!$role instanceof Role) {
            $role = Role::from($role);
        }
        if (!$this->roleAssignment->allowed($role)) {
            throw new ForbiddenError();
        }
        $firstName = Name::fromString($args['user']['firstName']);
        $lastName = Name::fromString($args['user']['lastName']);

        // without a password, there's no credential, so they can't sign in with one until they activate or reset it
        $password = null;
        if ($args['user']['setPassword']) {
            $password = $args['user']['password'] ?? null;
            // checked here because it's hashed separately from the command
            try {
                Assert::passwordAllowed(
                    $password,
                    $email,
                    $firstName,
                    $lastName,
                    null,
                    $this->passwordStrength,
                    $this->pwnedHttpClient,
                );
            } catch (\InvalidArgumentException $e) {
                throw new PasswordNotAllowedError($e->getMessage(), $e);
            }
        }

        $this->commandBus->dispatch(
            AdminAddUser::with(
                $userId,
                $email,
                $role,
                $args['user']['active'],
                $firstName,
                $lastName,
                $args['user']['sendInvite'],
                UserData::fromArray($args['user']['userData']),
            ),
        );

        // the hash is deliberately not part of the command: stored after the
        // user exists so a rejected command doesn't leave a stray credential
        if (null !== $password) {
            $this->passwordStore->store($userId, ($this->passwordHasher)($role, $password));
        }

        return [
            'userId' => $userId,
            'email'  => $email,
            'active' => $args['user']['active'],
        ];
    }
}
