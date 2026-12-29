<?php

declare(strict_types=1);

namespace App\Tests\Security;

use App\Entity\User;
use App\Infrastructure\Service\UserPasswordStore;
use App\Model\User\Command\UpgradePassword;
use App\Security\UserProvider;
use App\Tests\BaseTestCase;
use Doctrine\Persistence\ManagerRegistry;
use Doctrine\Persistence\Mapping\ClassMetadata;
use Doctrine\Persistence\ObjectManager;
use Doctrine\Persistence\ObjectRepository;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Group;
use Symfony\Component\Messenger\Envelope;
use Symfony\Component\Messenger\MessageBusInterface;
use Symfony\Component\Security\Core\Exception\UnsupportedUserException;
use Symfony\Component\Security\Core\Exception\UserNotFoundException;
use Symfony\Component\Security\Core\User\PasswordAuthenticatedUserInterface;
use Symfony\Component\Security\Core\User\UserInterface;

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

        $userId = $faker->userId();
        $hashedPassword = $faker->password();

        $user = \Mockery::mock(User::class);
        $user->shouldReceive('userId')
            ->andReturn($userId);
        $user->shouldReceive('upgradePassword')
            ->once()
            ->with($hashedPassword);

        $this->passwordStore->shouldReceive('store')
            ->once()
            ->with($userId, $hashedPassword);

        $this->commandBus->shouldReceive('dispatch')
            ->once()
            ->with(\Mockery::on(
                static fn (UpgradePassword $command): bool => $command->userId()->sameValueAs($userId),
            ))
            ->andReturn(new Envelope(new \stdClass()));

        $this->getUserProvider()->upgradePassword($user, $hashedPassword);
    }

    public function testUpgradePasswordWrongUserType(): void
    {
        $faker = $this->faker();

        $user = \Mockery::mock(PasswordAuthenticatedUserInterface::class);

        $this->passwordStore->shouldNotReceive('store');
        $this->commandBus->shouldNotReceive('dispatch');

        $this->getUserProvider()->upgradePassword($user, $faker->password());
    }

    public function testLoadUserByIdentifier(): void
    {
        $email = $this->faker()->email();
        $user = \Mockery::mock(User::class);

        $repository = \Mockery::mock(ObjectRepository::class);
        $repository->shouldReceive('findOneBy')
            ->once()
            ->with(['email' => $email])
            ->andReturn($user);

        $result = $this->getUserProvider($this->createRegistry($repository))
            ->loadUserByIdentifier($email);

        $this->assertSame($user, $result);
    }

    public function testLoadUserByIdentifierNotFound(): void
    {
        $email = $this->faker()->email();

        $repository = \Mockery::mock(ObjectRepository::class);
        $repository->shouldReceive('findOneBy')
            ->once()
            ->with(['email' => $email])
            ->andReturnNull();

        $this->expectException(UserNotFoundException::class);

        $this->getUserProvider($this->createRegistry($repository))
            ->loadUserByIdentifier($email);
    }

    #[Group('legacy')]
    public function testRefreshUser(): void
    {
        $id = ['userId' => $this->faker()->uuid()];
        $user = \Mockery::mock(User::class);
        $refreshedUser = \Mockery::mock(User::class);

        $repository = \Mockery::mock(ObjectRepository::class);
        $repository->shouldReceive('find')
            ->once()
            ->with($id)
            ->andReturn($refreshedUser);

        $classMetadata = \Mockery::mock(ClassMetadata::class);
        $classMetadata->shouldReceive('getIdentifierValues')
            ->once()
            ->with($user)
            ->andReturn($id);

        $result = $this->getUserProvider($this->createRegistry($repository, $classMetadata))
            ->refreshUser($user);

        $this->assertSame($refreshedUser, $result);
    }

    public function testRefreshUserWrongUserType(): void
    {
        $this->expectException(UnsupportedUserException::class);

        $this->getUserProvider()->refreshUser(\Mockery::mock(UserInterface::class));
    }

    #[DataProvider('supportsClassProvider')]
    public function testSupportsClass(string $class, bool $expected): void
    {
        $this->assertSame($expected, $this->getUserProvider()->supportsClass($class));
    }

    public static function supportsClassProvider(): \Generator
    {
        yield 'user' => [User::class, true];
        yield 'user subclass' => [\Mockery::mock(User::class)::class, true];
        yield 'other user' => [\Mockery::mock(UserInterface::class)::class, false];
    }

    private function getUserProvider(?ManagerRegistry $registry = null): UserProvider
    {
        return new UserProvider(
            $registry ?? \Mockery::mock(ManagerRegistry::class),
            $this->commandBus,
            $this->passwordStore,
        );
    }

    /**
     * @param ObjectRepository<User>   $repository
     * @param ClassMetadata<User>|null $classMetadata
     */
    private function createRegistry(ObjectRepository $repository, ?ClassMetadata $classMetadata = null): ManagerRegistry
    {
        $objectManager = \Mockery::mock(ObjectManager::class);
        $objectManager->shouldReceive('getRepository')
            ->with(User::class)
            ->andReturn($repository);
        if (null !== $classMetadata) {
            $objectManager->shouldReceive('getClassMetadata')
                ->with(User::class)
                ->andReturn($classMetadata);
        }

        $registry = \Mockery::mock(ManagerRegistry::class);
        $registry->shouldReceive('getManager')
            ->andReturn($objectManager);

        return $registry;
    }
}
