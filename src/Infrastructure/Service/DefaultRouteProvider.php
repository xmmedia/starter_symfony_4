<?php

declare(strict_types=1);

namespace App\Infrastructure\Service;

use App\Security\Security;

readonly class DefaultRouteProvider
{
    public function __construct(private Security $security)
    {
    }

    /**
     * @return array{0: string, 1?: array<string, string>}
     */
    public function __invoke(): array
    {
        // @todo-symfony if building an admin only app (adjust ApplicationAvailabilityFunctionalTest accordingly)
        if ($this->security->isLoggedIn()) {
            if ($this->security->hasAdminRole()) {
                return ['admin_default'];
            }

            return ['user_default', ['path' => 'dashboard']];
        }

        return ['app_login'];
    }
}
