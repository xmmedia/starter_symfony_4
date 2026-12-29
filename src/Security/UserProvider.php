<?php

declare(strict_types=1);

namespace App\Security;

use App\Entity\User;
use App\Infrastructure\Service\UserPasswordStore;
use App\Model\User\Command\UpgradePassword;
use Doctrine\Persistence\ManagerRegistry;
use Symfony\Bridge\Doctrine\Security\User\EntityUserProvider;
use Symfony\Component\Messenger\MessageBusInterface;
use Symfony\Component\Security\Core\User\PasswordAuthenticatedUserInterface;
use Symfony\Component\Security\Core\User\PasswordUpgraderInterface;
use Symfony\Component\Security\Core\User\UserInterface;
use Symfony\Component\Security\Core\User\UserProviderInterface;

/**
 * @implements UserProviderInterface<User>
 */
class UserProvider implements UserProviderInterface, PasswordUpgraderInterface
{
    /** @var EntityUserProvider<User> */
    private readonly EntityUserProvider $entityUserProvider;

    public function __construct(
        ManagerRegistry $registry,
        private readonly MessageBusInterface $commandBus,
        private readonly UserPasswordStore $passwordStore,
    ) {
        $this->entityUserProvider = new EntityUserProvider($registry, User::class, 'email');
    }

    /**
     * @param User|PasswordAuthenticatedUserInterface $user
     */
    #[\Override]
    public function upgradePassword(
        PasswordAuthenticatedUserInterface $user,
        #[\SensitiveParameter]
        string $newHashedPassword,
    ): void {
        if (!$user instanceof User) {
            return;
        }

        // the hash is deliberately not part of the command
        $this->passwordStore->store($user->userId(), $newHashedPassword);

        $this->commandBus->dispatch(
            UpgradePassword::now($user->userId()),
        );

        $user->upgradePassword($newHashedPassword);
    }

    #[\Override]
    public function loadUserByIdentifier(string $identifier): UserInterface
    {
        return $this->entityUserProvider->loadUserByIdentifier($identifier);
    }

    #[\Override]
    public function refreshUser(UserInterface $user): UserInterface
    {
        return $this->entityUserProvider->refreshUser($user);
    }

    #[\Override]
    public function supportsClass(string $class): bool
    {
        return $this->entityUserProvider->supportsClass($class);
    }
}
