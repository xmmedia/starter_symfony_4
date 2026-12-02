<?php

declare(strict_types=1);

namespace App\GraphQl\Mutation\User;

use App\GraphQl\Error\PasswordNotAllowedError;
use App\Infrastructure\Service\UserPasswordStore;
use App\Model\User\Command\ChangePassword;
use App\Security\PasswordHasher;
use App\Security\Security;
use App\Util\Assert;
use Overblog\GraphQLBundle\Definition\Argument;
use Overblog\GraphQLBundle\Definition\Resolver\MutationInterface;
use Symfony\Component\Messenger\MessageBusInterface;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;
use Symfony\Contracts\HttpClient\HttpClientInterface;
use Xm\SymfonyBundle\Util\PasswordStrengthInterface;
use Xm\SymfonyBundle\Util\StringUtil;

final readonly class UserPasswordMutation implements MutationInterface
{
    public function __construct(
        private MessageBusInterface $commandBus,
        private UserPasswordHasherInterface $userPasswordHasher,
        private PasswordHasher $passwordHasher,
        private UserPasswordStore $passwordStore,
        private Security $security,
        private ?PasswordStrengthInterface $passwordStrength = null,
        private ?HttpClientInterface $pwnedHttpClient = null,
    ) {
    }

    /**
     * @return array{success: bool}
     */
    public function __invoke(#[\SensitiveParameter] Argument $args): array
    {
        $user = $this->security->getUser();

        $currentPassword = $args['user']['currentPassword'];
        $newPassword = $args['user']['newPassword'];

        // check current password
        Assert::notEmpty(
            // trim to check for empty, but keep for check
            StringUtil::trim($currentPassword),
            'Current password cannot be empty.',
        );
        Assert::true(
            $this->userPasswordHasher->isPasswordValid($user, $currentPassword),
            'Current password does not match.',
        );

        try {
            Assert::passwordAllowed(
                $newPassword,
                $user->email(),
                $user->firstName(),
                $user->lastName(),
                null,
                $this->passwordStrength,
                $this->pwnedHttpClient,
            );
        } catch (\InvalidArgumentException $e) {
            throw new PasswordNotAllowedError($e->getMessage(), $e);
        }

        // the hash is deliberately not part of the command
        $this->passwordStore->store(
            $user->userId(),
            ($this->passwordHasher)($user->firstRole(), $newPassword),
        );

        $this->commandBus->dispatch(
            ChangePassword::now($user->userId()),
        );

        return [
            'success' => true,
        ];
    }
}
