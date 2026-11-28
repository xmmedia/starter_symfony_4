<?php

declare(strict_types=1);

namespace App\Tests\Security;

use App\Entity\User;
use App\Infrastructure\Service\UserPasswordStore;
use App\Model\User\Command\UpgradePassword;
use App\Security\UserProvider;
use App\Tests\BaseTestCase;
use Doctrine\Persistence\ManagerRegistry;
use Symfony\Component\Messenger\Envelope;
use Symfony\Component\Messenger\MessageBusInterface;
use Symfony\Component\Security\Core\User\PasswordAuthenticatedUserInterface;

class UserProviderTest extends BaseTestCase
{
    /** @var MessageBusInterface|\Mockery\MockInterface */
    private MessageBusInterface $commandBus;

    /** @var UserPasswordStore|\Mockery\MockInterface */
    private UserPasswordStore $passwordStore;

    #[\Override]
    protected function setUp(): void
    {
        $this->commandBus = \Mockery::mock(MessageBusInterface::class);
        $this->passwordStore = \Mockery::mock(UserPasswordStore::class);
    }

    public function testUpgradePassword(): void
    {
        $faker = $this->faker();

        $user = \Mockery::mock(User::class);
        $user->shouldReceive('userId')
            ->andReturn($faker->userId());
        $user->shouldReceive('upgradePassword')->once();

        $this->passwordStore->shouldReceive('store')
            ->once();

        $this->commandBus->shouldReceive('dispatch')
            ->once()
            ->with(\Mockery::type(UpgradePassword::class))
            ->andReturn(new Envelope(new \stdClass()));

        $this->getUserProvider()->upgradePassword($user, $faker->password());
    }

    public function testUpgradePasswordWrongUserType(): void
    {
        $faker = $this->faker();

        $user = \Mockery::mock(PasswordAuthenticatedUserInterface::class);

        $this->passwordStore->shouldNotReceive('store');
        $this->commandBus->shouldNotReceive('dispatch');

        $this->getUserProvider()->upgradePassword($user, $faker->password());
    }

    private function getUserProvider(): UserProvider
    {
        return new UserProvider(
            \Mockery::mock(ManagerRegistry::class),
            $this->commandBus,
            $this->passwordStore,
        );
    }
}
