<?php

declare(strict_types=1);

namespace App\GraphQl\Mutation\User;

use App\Controller\SecurityController;
use App\GraphQl\Error\PasswordNotAllowedError;
use App\Infrastructure\Service\UserPasswordStore;
use App\Model\User\Command\ChangePassword;
use App\Model\User\Command\VerifyUser;
use App\Security\PasswordHasher;
use App\Security\Security;
use App\Util\Assert;
use Overblog\GraphQLBundle\Definition\Argument;
use Overblog\GraphQLBundle\Definition\Resolver\MutationInterface;
use Symfony\Component\Messenger\MessageBusInterface;
use Symfony\Contracts\HttpClient\HttpClientInterface;
use SymfonyCasts\Bundle\ResetPassword\Exception\ExpiredResetPasswordTokenException;
use SymfonyCasts\Bundle\ResetPassword\Exception\InvalidResetPasswordTokenException;
use SymfonyCasts\Bundle\ResetPassword\ResetPasswordHelperInterface;
use Xm\SymfonyBundle\Infrastructure\GraphQl\Error\LinkExpiredError;
use Xm\SymfonyBundle\Infrastructure\GraphQl\Error\NotFoundError;
use Xm\SymfonyBundle\Infrastructure\Service\RequestInfoProvider;
use Xm\SymfonyBundle\Util\PasswordStrengthInterface;

final readonly class UserRecoverResetMutation implements MutationInterface
{
    public function __construct(
        private MessageBusInterface $commandBus,
        private PasswordHasher $passwordHasher,
        private UserPasswordStore $passwordStore,
        private ResetPasswordHelperInterface $resetPasswordHelper,
        private Security $security,
        private RequestInfoProvider $requestProvider,
        private ?PasswordStrengthInterface $passwordStrength = null,
        private ?HttpClientInterface $pwnedHttpClient = null,
    ) {
    }

    /**
     * @return array{success: bool}
     */
    public function __invoke(#[\SensitiveParameter] Argument $args): array
    {
        if ($this->security->isGranted('IS_AUTHENTICATED_REMEMBERED')) {
            throw new NotFoundError('Logged in users cannot change their password this way.');
        }

        $session = $this->requestProvider->currentRequest()->getSession();
        $token = $session->get(SecurityController::TOKEN_SESSION_KEY);
        $newPassword = $args['newPassword'];

        if (!$token) {
            throw new NotFoundError('The token is invalid.');
        }

        try {
            $user = $this->resetPasswordHelper->validateTokenAndFetchUser($token);
        } catch (InvalidResetPasswordTokenException $e) {
            throw new NotFoundError('The token is invalid.', $e);
        } catch (ExpiredResetPasswordTokenException $e) {
            throw new LinkExpiredError('The link has expired.', $e);
        }

        // otherwise the password would be stored, then the change rejected
        if (!$user->active()) {
            throw new NotFoundError('The token is invalid.');
        }

        // done here because we need the user entity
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
        // stored before verifying, so a failure can't verify the user without the new password
        $this->passwordStore->store(
            $user->userId(),
            ($this->passwordHasher)($user->firstRole(), $newPassword),
        );

        if (!$user->verified()) {
            $this->commandBus->dispatch(
                VerifyUser::now($user->userId()),
            );
        }

        $this->commandBus->dispatch(
            ChangePassword::now($user->userId()),
        );

        $this->resetPasswordHelper->removeResetRequest($token);
        $session->remove(SecurityController::TOKEN_SESSION_KEY);

        // we would log the user in right away, but as we don't have a request
        // and the projection might not be caught up, we don't try

        return [
            'success' => true,
        ];
    }
}
