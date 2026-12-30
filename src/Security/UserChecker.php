<?php

declare(strict_types=1);

namespace App\Security;

use App\Entity\User;
use Symfony\Component\Security\Core\Authentication\Token\TokenInterface;
use Symfony\Component\Security\Core\User\UserCheckerInterface;
use Symfony\Component\Security\Core\User\UserInterface;
use Xm\SymfonyBundle\Security\Exception\AccountInactiveException;
use Xm\SymfonyBundle\Security\Exception\AccountNotVerifiedException;

class UserChecker implements UserCheckerInterface
{
    #[\Override]
    public function checkPreAuth(UserInterface $user): void
    {
    }

    /**
     * Exceptions/messages generated here can be displayed to the user
     * because they've entered the correct password or opened a valid login link.
     */
    #[\Override]
    public function checkPostAuth(UserInterface $user, ?TokenInterface $token = null): void
    {
        if (!$user instanceof User) {
            return;
        }

        if (!$user->verified()) {
            $ex = new AccountNotVerifiedException('User account has not been verified.');
            $ex->setUser($user);
            throw $ex;
        }

        if (!$user->active()) {
            $ex = new AccountInactiveException('User account is not active.');
            $ex->setUser($user);
            throw $ex;
        }
    }
}
