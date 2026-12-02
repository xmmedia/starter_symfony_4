<?php

declare(strict_types=1);

namespace App\Projection\User;

use App\Entity\User;
use App\Model\User\Exception\UserNotFound;
use App\Model\User\UserId;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\Persistence\ManagerRegistry;

/**
 * @extends ServiceEntityRepository<User>
 *
 * @method User|null find(UserId $id, \Doctrine\DBAL\LockMode|int|null $lockMode = null, int|null $lockVersion = null)
 * @method User|null findOneBy(array<string, mixed> $criteria, array<string, string>|null $orderBy = null)
 * @method User[]    findAll()
 * @method User[]    findBy(array<string, mixed> $criteria, array<string, string>|null $orderBy = null, int|null $limit = null, int|null $offset = null)
 * @method User|null findOneByEmail(\Xm\SymfonyBundle\Model\Email $email, array<string, string>|null $orderBy = null)
 */
class UserFinder extends ServiceEntityRepository
{
    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, User::class);
    }

    public function findOrThrow(UserId $id): User
    {
        $user = $this->find($id);
        if (!$user) {
            throw UserNotFound::withUserId($id);
        }

        return $user;
    }

    public function findRefreshed(UserId $id): ?User
    {
        $user = $this->find($id);

        if (!$user) {
            return null;
        }

        $this->getEntityManager()->refresh($user);

        return $user;
    }

    /**
     * @return User[]
     */
    public function findByFilters(UserFilters $filters): array
    {
        $rsm = $this->createResultSetMappingBuilder('u');
        $select = $rsm->generateSelectClause();
        $queryParts = new UserFilterQueryBuilder()->queryParts($filters);

        $sql = <<<Query
SELECT {$select}
FROM `user` u
{$queryParts['join']}
WHERE {$queryParts['where']}
GROUP BY u.user_id
ORDER BY {$queryParts['order']}
LIMIT :offset, :maxResults
Query;

        if ($filters->applied(UserFilters::OFFSET)) {
            $queryParts['parameters']['offset'] = (int) $filters->get(UserFilters::OFFSET);
        } else {
            $queryParts['parameters']['offset'] = 0;
        }
        $queryParts['parameters']['maxResults'] = 30;

        $query = $this->getEntityManager()->createNativeQuery($sql, $rsm);
        $query->setParameters($queryParts['parameters']);

        return $query->getResult();
    }

    /**
     * Retrieve the total count based on filters.
     */
    public function countByFilters(UserFilters $filters): int
    {
        $queryParts = new UserFilterQueryBuilder()->queryParts($filters);
        // only used to order the results
        unset(
            $queryParts['parameters']['fullName'],
            $queryParts['parameters']['firstWord'],
            $queryParts['parameters']['lastWord'],
        );

        $sql = <<<Query
SELECT COUNT(DISTINCT u.user_id)
FROM `user` u
{$queryParts['join']}
WHERE {$queryParts['where']}
Query;

        return (int) $this->getEntityManager()->getConnection()
            ->executeQuery(
                $sql,
                $queryParts['parameters'],
                $queryParts['parameterTypes'],
            )
            ->fetchNumeric()[0];
    }
}
