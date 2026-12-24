<?php

declare(strict_types=1);

namespace App\Model\User\Service;

use App\Model\User\UserIdInterface;
use Xm\SymfonyBundle\Model\Email;

interface ChecksUniqueUsersEmail
{
    #[\NoDiscard('it returns the ID of the user with the email, instead of throwing')]
    public function __invoke(Email $email): ?UserIdInterface;
}
