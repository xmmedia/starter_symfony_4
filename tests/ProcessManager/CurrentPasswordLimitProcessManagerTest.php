<?php

declare(strict_types=1);

namespace App\Tests\ProcessManager;

use App\Model\User\Event\AdminChangedPassword;
use App\Model\User\Event\ChangedPassword;
use App\ProcessManager\CurrentPasswordLimitProcessManager;
use App\Tests\BaseTestCase;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;
use Symfony\Component\RateLimiter\RateLimiterFactory;
use Symfony\Component\RateLimiter\Storage\InMemoryStorage;
use Xm\SymfonyBundle\Security\CurrentPasswordChecker;

class CurrentPasswordLimitProcessManagerTest extends BaseTestCase
{
    /**
     * @return iterable<string, array{class-string<ChangedPassword|AdminChangedPassword>}>
     */
    public static function eventProvider(): iterable
    {
        yield 'changed' => [ChangedPassword::class];
        yield 'changed by an admin' => [AdminChangedPassword::class];
    }

    /**
     * @param class-string<ChangedPassword|AdminChangedPassword> $event
     */
    #[DataProvider('eventProvider')]
    public function test(string $event): void
    {
        $userId = $this->faker()->userId();
        $limiter = new RateLimiterFactory(
            ['id' => 'password_check', 'policy' => 'sliding_window', 'limit' => 5, 'interval' => '15 minutes'],
            new InMemoryStorage(),
        );
        $limiter->create($userId->toString())->consume(5);
        $currentPasswordChecker = new CurrentPasswordChecker(
            \Mockery::mock(UserPasswordHasherInterface::class),
            $limiter,
        );

        (new CurrentPasswordLimitProcessManager($currentPasswordChecker))($event::now($userId));

        $this->assertSame(5, $limiter->create($userId->toString())->consume(0)->getRemainingTokens());
    }
}
