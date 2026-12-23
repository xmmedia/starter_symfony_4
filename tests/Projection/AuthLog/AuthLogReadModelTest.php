<?php

declare(strict_types=1);

namespace App\Tests\Projection\AuthLog;

use App\Projection\AuthLog\AuthLogReadModel;
use App\Projection\Table;
use App\Tests\BaseTestCase;
use Carbon\CarbonImmutable;
use Doctrine\DBAL\Connection;
use Doctrine\DBAL\Result;
use Doctrine\DBAL\Types\Types;

class AuthLogReadModelTest extends BaseTestCase
{
    public function testInit(): void
    {
        $connection = \Mockery::mock(Connection::class);
        $connection->shouldReceive('executeQuery')
            ->twice()
            ->andReturn(\Mockery::mock(Result::class));

        new AuthLogReadModel($connection)->init();
    }

    public function testInitCreatesTableSql(): void
    {
        $connection = \Mockery::mock(Connection::class);
        $connection->shouldReceive('executeQuery')
            ->once()
            ->with(\Mockery::on(static fn ($sql): bool => str_contains($sql, 'CREATE TABLE')
                && str_contains($sql, Table::AUTH_LOG)
                && str_contains($sql, 'auth_log_id')
                && str_contains($sql, 'event_type')
                && str_contains($sql, 'occurred_at')))
            ->andReturn(\Mockery::mock(Result::class));

        $connection->shouldReceive('executeQuery')
            ->once()
            ->with(\Mockery::on(static fn ($sql): bool => str_contains($sql, 'ALTER TABLE')
                && str_contains($sql, 'ADD PRIMARY KEY')))
            ->andReturn(\Mockery::mock(Result::class));

        new AuthLogReadModel($connection)->init();
    }

    public function testInsert(): void
    {
        $faker = $this->faker();

        $data = [
            'auth_log_id' => $faker->uuid(),
            'event_type'  => 'LOGIN',
            'user_id'     => $faker->uuid(),
            'ip_address'  => $faker->ipv4(),
            'occurred_at' => CarbonImmutable::now(),
        ];
        $connection = \Mockery::mock(Connection::class);
        $connection->shouldReceive('insert')
            ->once()
            ->with(Table::AUTH_LOG, $data, ['occurred_at' => Types::DATETIME_IMMUTABLE]);

        $readModel = new AuthLogReadModel($connection);

        $method = new \ReflectionClass($readModel)->getMethod('insert');
        $method->invoke($readModel, $data);
    }

    public function testInsertCutsLongValues(): void
    {
        $connection = \Mockery::mock(Connection::class);
        $connection->shouldReceive('insert')
            ->once()
            ->with(
                Table::AUTH_LOG,
                [
                    'email'      => str_repeat('é', 254),
                    'user_agent' => str_repeat('a', 500),
                ],
                ['occurred_at' => Types::DATETIME_IMMUTABLE],
            );

        $readModel = new AuthLogReadModel($connection);

        $method = new \ReflectionClass($readModel)->getMethod('insert');
        $method->invoke($readModel, [
            'email'      => str_repeat('é', 255),
            'user_agent' => str_repeat('a', 501),
        ]);
    }

    public function testInsertNullValues(): void
    {
        $data = ['email' => null, 'user_agent' => null];

        $connection = \Mockery::mock(Connection::class);
        $connection->shouldReceive('insert')
            ->once()
            ->with(Table::AUTH_LOG, $data, ['occurred_at' => Types::DATETIME_IMMUTABLE]);

        $readModel = new AuthLogReadModel($connection);

        $method = new \ReflectionClass($readModel)->getMethod('insert');
        $method->invoke($readModel, $data);
    }
}
