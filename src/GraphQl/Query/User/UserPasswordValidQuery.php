<?php

declare(strict_types=1);

namespace App\GraphQl\Query\User;

use App\Security\Security;
use Overblog\GraphQLBundle\Definition\Resolver\QueryInterface;
use Xm\SymfonyBundle\Security\CurrentPasswordChecker;

final readonly class UserPasswordValidQuery implements QueryInterface
{
    public function __construct(
        private CurrentPasswordChecker $currentPasswordChecker,
        private Security $security,
    ) {
    }

    /**
     * Wrong passwords count against the user's limit (TOO_MANY_REQUESTS once it's used up), like changing it.
     *
     * @return array{valid: bool}
     */
    public function __invoke(#[\SensitiveParameter] string $password): array
    {
        $currentUser = $this->security->getUser();
        if (!$currentUser) {
            throw new \RuntimeException('Must be logged in to access.');
        }

        return [
            'valid' => $this->currentPasswordChecker->check($currentUser, $password),
        ];
    }
}
