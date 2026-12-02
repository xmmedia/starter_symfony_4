<?php

declare(strict_types=1);

namespace App\Tests\Projection\User;

use App\Model\User\Role;
use App\Projection\User\UserFilterQueryBuilder;
use App\Projection\User\UserFilters;
use App\Tests\BaseTestCase;

class UserFilterQueryBuilderTest extends BaseTestCase
{
    private const string FULL_NAME_ORDER = 'CONCAT_WS(\' \', u.first_name, u.last_name) LIKE :fullName DESC, '
        .'(u.first_name LIKE :firstWord AND u.last_name LIKE :lastWord) DESC, ';

    /**
     * @var array<string, string|array<string, mixed>>
     */
    private array $defaultParts = [
        'join'           => '',
        'where'          => '1',
        'order'          => 'u.first_name ASC, u.last_name ASC, u.email ASC',
        'parameters'     => [],
        'parameterTypes' => [],
    ];

    public function testQueryNoSeparator(): void
    {
        $filters = UserFilters::fromArray([
            UserFilters::Q => 'name',
        ]);

        $result = new UserFilterQueryBuilder()->queryParts($filters);

        $expected = $this->defaultParts;
        $expected['where'] = '1 AND (u.email LIKE :q0 OR u.first_name LIKE :q0 OR u.last_name LIKE :q0)';
        $expected['parameters']['q0'] = '%name%';

        $this->assertEquals($expected, $result);
    }

    public function testQueryWithSeparator(): void
    {
        $filters = UserFilters::fromArray([
            UserFilters::Q => 'name1 name2',
        ]);

        $result = new UserFilterQueryBuilder()->queryParts($filters);

        $expected = $this->defaultParts;
        $expected['where'] = '1 AND (u.email LIKE :q0 OR u.first_name LIKE :q0 OR u.last_name LIKE :q0 OR u.email LIKE :q1 OR u.first_name LIKE :q1 OR u.last_name LIKE :q1)';
        $expected['parameters']['q0'] = '%name1%';
        $expected['parameters']['q1'] = '%name2%';
        $expected['order'] = self::FULL_NAME_ORDER.$this->defaultParts['order'];
        $expected['parameters']['fullName'] = 'name1 name2%';
        $expected['parameters']['firstWord'] = 'name1%';
        $expected['parameters']['lastWord'] = 'name2%';

        $this->assertEquals($expected, $result);
    }

    public function testQueryFullNameExtraWhitespace(): void
    {
        $firstName = $this->faker()->firstName();
        $lastName = $this->faker()->lastName();

        $filters = UserFilters::fromArray([
            UserFilters::Q => $firstName."  \t".$lastName,
        ]);

        $result = new UserFilterQueryBuilder()->queryParts($filters);

        $this->assertStringStartsWith(self::FULL_NAME_ORDER, $result['order']);
        $this->assertSame($firstName.' '.$lastName.'%', $result['parameters']['fullName']);
        $this->assertSame($firstName.'%', $result['parameters']['firstWord']);
        $this->assertSame($lastName.'%', $result['parameters']['lastWord']);
    }

    public function testQueryFullNameWithMiddleName(): void
    {
        $firstName = $this->faker()->firstName();
        $middleInitial = $this->faker()->randomLetter();
        $lastName = $this->faker()->lastName();

        $filters = UserFilters::fromArray([
            UserFilters::Q => $firstName.' '.$middleInitial.' '.$lastName,
        ]);

        $result = new UserFilterQueryBuilder()->queryParts($filters);

        $this->assertStringStartsWith(self::FULL_NAME_ORDER, $result['order']);
        $this->assertSame($firstName.' '.$middleInitial.' '.$lastName.'%', $result['parameters']['fullName']);
        $this->assertSame($firstName.'%', $result['parameters']['firstWord']);
        $this->assertSame($lastName.'%', $result['parameters']['lastWord']);
    }

    public function testQueryCommaSeparatedNotFullName(): void
    {
        $filters = UserFilters::fromArray([
            UserFilters::Q => $this->faker()->firstName().','.$this->faker()->lastName(),
        ]);

        $result = new UserFilterQueryBuilder()->queryParts($filters);

        $this->assertSame($this->defaultParts['order'], $result['order']);
        $this->assertArrayNotHasKey('fullName', $result['parameters']);
    }

    public function testQuerySingleWordNotFullName(): void
    {
        $filters = UserFilters::fromArray([
            UserFilters::Q => $this->faker()->firstName(),
        ]);

        $result = new UserFilterQueryBuilder()->queryParts($filters);

        $this->assertSame($this->defaultParts['order'], $result['order']);
        $this->assertArrayNotHasKey('fullName', $result['parameters']);
    }

    public function testQueryEmpty(): void
    {
        $filters = UserFilters::fromArray([
            UserFilters::Q => '',
        ]);

        $this->assertEquals($this->defaultParts, new UserFilterQueryBuilder()->queryParts($filters));
    }

    public function testEmail(): void
    {
        $filters = UserFilters::fromArray([
            UserFilters::EMAIL => 'email@email.com',
        ]);

        $result = new UserFilterQueryBuilder()->queryParts($filters);

        $expected = $this->defaultParts;
        $expected['where'] = '1 AND u.email LIKE :email';
        $expected['parameters']['email'] = '%email@email.com%';

        $this->assertEquals($expected, $result);
    }

    public function testEmailEmpty(): void
    {
        $filters = UserFilters::fromArray([
            UserFilters::EMAIL => '',
        ]);

        $this->assertEquals($this->defaultParts, new UserFilterQueryBuilder()->queryParts($filters));
    }

    public function testEmailExact(): void
    {
        $filters = UserFilters::fromArray([
            UserFilters::EMAIL_EXACT => 'email@email.com',
        ]);

        $result = new UserFilterQueryBuilder()->queryParts($filters);

        $expected = $this->defaultParts;
        $expected['where'] = '1 AND u.email LIKE :email';
        $expected['parameters']['email'] = 'email@email.com';

        $this->assertEquals($expected, $result);
    }

    public function testEmailExactEmpty(): void
    {
        $filters = UserFilters::fromArray([
            UserFilters::EMAIL_EXACT => '',
        ]);

        $this->assertEquals($this->defaultParts, new UserFilterQueryBuilder()->queryParts($filters));
    }

    public function testActive(): void
    {
        $filters = UserFilters::fromArray([
            UserFilters::ACTIVE => true,
        ]);

        $result = new UserFilterQueryBuilder()->queryParts($filters);

        $expected = $this->defaultParts;
        $expected['where'] = '1 AND u.active = true AND u.verified = true';

        $this->assertEquals($expected, $result);
    }

    public function testInactive(): void
    {
        $filters = UserFilters::fromArray([
            UserFilters::ACTIVE => false,
        ]);

        $result = new UserFilterQueryBuilder()->queryParts($filters);

        $expected = $this->defaultParts;
        $expected['where'] = '1 AND (u.active = false OR u.verified = false)';

        $this->assertEquals($expected, $result);
    }

    public function testAccountStatusActive(): void
    {
        $filters = UserFilters::fromArray([
            UserFilters::ACCOUNT_STATUS => 'ACTIVE',
        ]);

        $result = new UserFilterQueryBuilder()->queryParts($filters);

        $expected = $this->defaultParts;
        $expected['where'] = '1 AND u.active = true AND u.verified = true';

        $this->assertEquals($expected, $result);
    }

    public function testAccountStatusInactive(): void
    {
        $filters = UserFilters::fromArray([
            UserFilters::ACCOUNT_STATUS => 'INACTIVE',
        ]);

        $result = new UserFilterQueryBuilder()->queryParts($filters);

        $expected = $this->defaultParts;
        $expected['where'] = '1 AND (u.active = false OR u.verified = false)';

        $this->assertEquals($expected, $result);
    }

    public function testAccountStatusAll(): void
    {
        $filters = UserFilters::fromArray([
            UserFilters::ACCOUNT_STATUS => 'ALL',
        ]);

        $result = new UserFilterQueryBuilder()->queryParts($filters);

        $expected = $this->defaultParts;
        $expected['where'] = '1';

        $this->assertEquals($expected, $result);
    }

    public function testRoles(): void
    {
        $filters = UserFilters::fromArray([
            UserFilters::ROLES => [Role::ROLE_ADMIN],
        ]);

        $result = new UserFilterQueryBuilder()->queryParts($filters);

        $expected = $this->defaultParts;
        $expected['where'] = '1 AND (JSON_CONTAINS(u.roles, :role0) = 1)';
        $expected['parameters']['role0'] = '"ROLE_ADMIN"';

        $this->assertEquals($expected, $result);
    }

    public function testRolesMultiple(): void
    {
        $filters = UserFilters::fromArray([
            UserFilters::ROLES => [Role::ROLE_ADMIN, Role::ROLE_SUPER_ADMIN],
        ]);

        $result = new UserFilterQueryBuilder()->queryParts($filters);

        $expected = $this->defaultParts;
        $expected['where'] = '1 AND (JSON_CONTAINS(u.roles, :role0) = 1 OR JSON_CONTAINS(u.roles, :role1) = 1)';
        $expected['parameters']['role0'] = '"ROLE_ADMIN"';
        $expected['parameters']['role1'] = '"ROLE_SUPER_ADMIN"';

        $this->assertEquals($expected, $result);
    }

    public function testRolesEmpty(): void
    {
        $filters = UserFilters::fromArray([
            UserFilters::ROLES => [],
        ]);

        $this->assertEquals($this->defaultParts, new UserFilterQueryBuilder()->queryParts($filters));
    }
}
