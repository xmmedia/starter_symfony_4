<?php

declare(strict_types=1);

namespace App\Security;

use App\Entity\User;
use App\Model\User\Role;
use App\Util\Assert;
use Symfony\Component\Security\Core\Authentication\Token\TokenInterface;
use Symfony\Component\Security\Core\Authorization\Voter\AuthenticatedVoter;

class Security
{
    public function __construct(private readonly \Symfony\Bundle\SecurityBundle\Security $security)
    {
    }

    public function getUser(): ?User
    {
        $user = $this->security->getUser();

        Assert::nullOrIsInstanceOf($user, User::class);

        return $user;
    }

    #[\NoDiscard('it returns false when access is denied, instead of throwing')]
    public function isGranted(mixed $attributes, mixed $subject = null): bool
    {
        return $this->security->isGranted($attributes, $subject);
    }

    public function isLoggedIn(): bool
    {
        if (null === $this->getToken()) {
            return false;
        }

        return $this->isGranted(
            AuthenticatedVoter::IS_AUTHENTICATED_REMEMBERED,
        );
    }

    public function hasAdminRole(): bool
    {
        return $this->isGranted(Role::ROLE_ADMIN->value);
    }

    public function getToken(): ?TokenInterface
    {
        return $this->security->getToken();
    }
}
