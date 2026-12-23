<?php

declare(strict_types=1);

namespace App\GraphQl\Query\AuthLog;

use App\Entity\User;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\ORM\EntityNotFoundException;
use Overblog\GraphQLBundle\Definition\Resolver\QueryInterface;

/**
 * The log keeps the ID of a user that's since been deleted, for which Doctrine creates a lazy object that throws
 * when it's read.
 */
final readonly class AuthLogUserQuery implements QueryInterface
{
    public function __construct(private EntityManagerInterface $entityManager)
    {
    }

    public function __invoke(?User $user): ?User
    {
        if (null === $user) {
            return null;
        }

        try {
            $this->entityManager->initializeObject($user);
        } catch (EntityNotFoundException) {
            return null;
        }

        return $user;
    }
}
