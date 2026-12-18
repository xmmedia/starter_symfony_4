<?php

declare(strict_types=1);

namespace App\Tests\GraphQl\Query\User;

use App\Entity\User;
use App\GraphQl\Query\User\UserPasswordValidQuery;
use App\Security\Security;
use App\Tests\BaseTestCase;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;
use Symfony\Component\RateLimiter\RateLimiterFactory;
use Symfony\Component\RateLimiter\Storage\InMemoryStorage;
use Xm\SymfonyBundle\Infrastructure\GraphQl\Error\TooManyRequestsError;
use Xm\SymfonyBundle\Security\CurrentPasswordChecker;

class UserPasswordValidQueryTest extends BaseTestCase
{
    #[DataProvider('validProvider')]
    public function testThePasswordsChecked(bool $valid): void
    {
        $password = $this->faker()->password();
        $currentUser = $this->user();

        $userPasswordHasher = \Mockery::mock(UserPasswordHasherInterface::class);
        $userPasswordHasher->shouldReceive('isPasswordValid')
            ->once()
            ->with($currentUser, $password)
            ->andReturn($valid);

        $result = new UserPasswordValidQuery(
            $this->checker($userPasswordHasher),
            $this->security($currentUser),
        )($password);

        $this->assertEquals(['valid' => $valid], $result);
    }

    /**
     * @return iterable<array{bool}>
     */
    public static function validProvider(): iterable
    {
        yield [true];
        yield [false];
    }

    public function testTooManyWrongPasswords(): void
    {
        $currentUser = $this->user();

        $userPasswordHasher = \Mockery::mock(UserPasswordHasherInterface::class);
        $userPasswordHasher->shouldReceive('isPasswordValid')
            ->times(5)
            ->andReturnFalse();

        $query = new UserPasswordValidQuery($this->checker($userPasswordHasher), $this->security($currentUser));
        for ($i = 0; $i < 5; ++$i) {
            $this->assertEquals(['valid' => false], $query($this->faker()->password()));
        }

        $this->expectException(TooManyRequestsError::class);

        $query($this->faker()->password());
    }

    public function testNotLoggedIn(): void
    {
        $this->expectException(\RuntimeException::class);

        new UserPasswordValidQuery(
            $this->checker(\Mockery::mock(UserPasswordHasherInterface::class)),
            $this->security(null),
        )($this->faker()->password());
    }

    private function user(): User
    {
        $user = \Mockery::mock(User::class);
        $user->allows('userId')->andReturn($this->faker()->userId());

        return $user;
    }

    private function security(?User $user): Security
    {
        $security = \Mockery::mock(Security::class);
        $security->shouldReceive('getUser')->andReturn($user);

        return $security;
    }

    private function checker(UserPasswordHasherInterface $userPasswordHasher): CurrentPasswordChecker
    {
        return new CurrentPasswordChecker(
            $userPasswordHasher,
            new RateLimiterFactory(
                ['id' => 'password_check', 'policy' => 'sliding_window', 'limit' => 5, 'interval' => '15 minutes'],
                new InMemoryStorage(),
            ),
        );
    }
}
