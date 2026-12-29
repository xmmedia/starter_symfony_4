<?php

declare(strict_types=1);

namespace App\Tests\GraphQl\Mutation\User;

use App\GraphQl\Error\PasswordNotAllowedError;
use App\GraphQl\Mutation\User\AdminUserAddMutation;
use App\Infrastructure\Service\UserPasswordStore;
use App\Model\User\Command\AdminAddUser;
use App\Model\User\Role;
use App\Security\PasswordHasher;
use App\Security\RoleAssignment;
use App\Tests\BaseTestCase;
use App\Tests\PwnedHttpClientMockTrait;
use Overblog\GraphQLBundle\Definition\Argument;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Component\Messenger\Envelope;
use Symfony\Component\Messenger\MessageBusInterface;
use Xm\SymfonyBundle\Infrastructure\GraphQl\Error\ForbiddenError;
use Xm\SymfonyBundle\Test\PasswordStrengthFake;

class AdminUserAddMutationTest extends BaseTestCase
{
    use PwnedHttpClientMockTrait;

    public function testNoPassword(): void
    {
        $faker = $this->faker();
        $data = [
            'userId'      => $faker->userId(),
            'email'       => $faker->email(),
            'setPassword' => false,
            'firstName'   => $faker->name(),
            'lastName'    => $faker->name(),
            'role'        => $faker->userRole(),
            'active'      => true,
            'sendInvite'  => true,
            'userData'    => $faker->userData()->toArray(),
        ];

        $commandBus = \Mockery::mock(MessageBusInterface::class);
        $commandBus->shouldReceive('dispatch')
            ->once()
            ->with(\Mockery::type(AdminAddUser::class))
            ->andReturn(new Envelope(new \stdClass()));

        $passwordHasher = \Mockery::mock(PasswordHasher::class);
        $passwordHasher->shouldNotReceive('__invoke');

        $passwordStore = \Mockery::mock(UserPasswordStore::class);
        $passwordStore->shouldNotReceive('store');

        $args = new Argument([
            'user' => $data,
        ]);

        $result = new AdminUserAddMutation(
            $commandBus,
            $passwordHasher,
            $passwordStore,
            $this->roleAssignment(),
            new PasswordStrengthFake(),
            $this->getPwnedHttpClient(),
        )($args);

        $expected = [
            'userId' => $data['userId'],
            'email'  => $data['email'],
            'active' => $data['active'],
        ];

        $this->assertEquals($expected, $result);
    }

    public function testPasswordTooLong(): void
    {
        $faker = $this->faker();
        $data = [
            'userId'      => $faker->userId(),
            'email'       => $faker->email(),
            'setPassword' => true,
            'password'    => $faker->string(4097),
            'firstName'   => $faker->name(),
            'lastName'    => $faker->name(),
            'role'        => $faker->userRole(),
            'active'      => true,
            'sendInvite'  => true,
            'userData'    => $faker->userData()->toArray(),
        ];

        $args = new Argument([
            'user' => $data,
        ]);

        $this->expectException(PasswordNotAllowedError::class);

        new AdminUserAddMutation(
            \Mockery::mock(MessageBusInterface::class),
            \Mockery::mock(PasswordHasher::class),
            \Mockery::mock(UserPasswordStore::class),
            $this->roleAssignment(),
            new PasswordStrengthFake(),
            $this->getPwnedHttpClient(),
        )($args);
    }

    /**
     * @param array{password?: null} $password
     */
    #[DataProvider('missingPasswordProvider')]
    public function testSetPasswordWithoutPassword(array $password): void
    {
        $faker = $this->faker();
        $data = [
            'userId'      => $faker->userId(),
            'email'       => $faker->email(),
            'setPassword' => true,
            'firstName'   => $faker->name(),
            'lastName'    => $faker->name(),
            'role'        => $faker->userRole(),
            'active'      => true,
            'sendInvite'  => true,
            'userData'    => $faker->userData()->toArray(),
            ...$password,
        ];

        $args = new Argument([
            'user' => $data,
        ]);

        $this->expectException(PasswordNotAllowedError::class);

        new AdminUserAddMutation(
            \Mockery::mock(MessageBusInterface::class),
            \Mockery::mock(PasswordHasher::class),
            \Mockery::mock(UserPasswordStore::class),
            $this->roleAssignment(),
            new PasswordStrengthFake(),
            $this->getPwnedHttpClient(),
        )($args);
    }

    public static function missingPasswordProvider(): \Generator
    {
        yield 'null' => [['password' => null]];
        yield 'not sent' => [[]];
    }

    public function testSetPassword(): void
    {
        $faker = $this->faker();
        $data = [
            'userId'      => $faker->userId(),
            'email'       => $faker->email(),
            'setPassword' => true,
            'password'    => $faker->password(),
            'firstName'   => $faker->name(),
            'lastName'    => $faker->name(),
            'role'        => $faker->userRole(),
            'active'      => true,
            'sendInvite'  => true,
            'userData'    => $faker->userData()->toArray(),
        ];

        $commandBus = \Mockery::mock(MessageBusInterface::class);
        $commandBus->shouldReceive('dispatch')
            ->once()
            ->with(\Mockery::type(AdminAddUser::class))
            ->andReturn(new Envelope(new \stdClass()));

        $passwordHasher = \Mockery::mock(PasswordHasher::class);
        $passwordHasher->shouldReceive('__invoke')
            ->once()
            ->with(\Mockery::type(Role::class), $data['password'])
            ->andReturn('string');

        $passwordStore = \Mockery::mock(UserPasswordStore::class);
        $passwordStore->shouldReceive('store')
            ->once();

        $args = new Argument([
            'user' => $data,
        ]);

        $result = new AdminUserAddMutation(
            $commandBus,
            $passwordHasher,
            $passwordStore,
            $this->roleAssignment(),
            new PasswordStrengthFake(),
            $this->getPwnedHttpClient(),
        )($args);

        $expected = [
            'userId' => $data['userId'],
            'email'  => $data['email'],
            'active' => $data['active'],
        ];

        $this->assertEquals($expected, $result);
    }

    public function testRoleAsString(): void
    {
        $faker = $this->faker();
        $data = [
            'userId'      => $faker->userId(),
            'email'       => $faker->email(),
            'setPassword' => false,
            'firstName'   => $faker->name(),
            'lastName'    => $faker->name(),
            'role'        => $faker->userRole()->value,
            'active'      => true,
            'sendInvite'  => true,
            'userData'    => $faker->userData()->toArray(),
        ];

        $commandBus = \Mockery::mock(MessageBusInterface::class);
        $commandBus->shouldReceive('dispatch')
            ->once()
            ->with(\Mockery::type(AdminAddUser::class))
            ->andReturn(new Envelope(new \stdClass()));

        $passwordHasher = \Mockery::mock(PasswordHasher::class);
        $passwordHasher->shouldNotReceive('__invoke');

        $passwordStore = \Mockery::mock(UserPasswordStore::class);
        $passwordStore->shouldNotReceive('store');

        $args = new Argument([
            'user' => $data,
        ]);

        $result = new AdminUserAddMutation(
            $commandBus,
            $passwordHasher,
            $passwordStore,
            $this->roleAssignment(),
            new PasswordStrengthFake(),
            $this->getPwnedHttpClient(),
        )($args);

        $expected = [
            'userId' => $data['userId'],
            'email'  => $data['email'],
            'active' => $data['active'],
        ];

        $this->assertEquals($expected, $result);
    }

    public function testRoleNotAllowed(): void
    {
        $faker = $this->faker();
        $args = new Argument([
            'user' => [
                'userId'      => $faker->userId(),
                'email'       => $faker->email(),
                'setPassword' => false,
                'firstName'   => $faker->name(),
                'lastName'    => $faker->name(),
                'role'        => Role::ROLE_SUPER_ADMIN,
                'userData'    => $faker->userData()->toArray(),
            ],
        ]);

        $roleAssignment = \Mockery::mock(RoleAssignment::class);
        $roleAssignment->shouldReceive('allowed')
            ->once()
            ->andReturnFalse();

        $this->expectException(ForbiddenError::class);

        new AdminUserAddMutation(
            \Mockery::mock(MessageBusInterface::class),
            \Mockery::mock(PasswordHasher::class),
            \Mockery::mock(UserPasswordStore::class),
            $roleAssignment,
            new PasswordStrengthFake(),
            $this->getPwnedHttpClient(),
        )($args);
    }

    private function roleAssignment(): RoleAssignment
    {
        $roleAssignment = \Mockery::mock(RoleAssignment::class);
        $roleAssignment->shouldReceive('allowed')
            ->andReturnTrue();

        return $roleAssignment;
    }
}
