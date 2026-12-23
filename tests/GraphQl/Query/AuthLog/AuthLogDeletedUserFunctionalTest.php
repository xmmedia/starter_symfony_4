<?php

declare(strict_types=1);

namespace App\Tests\GraphQl\Query\AuthLog;

use App\Entity\AuthLog;
use App\Entity\User;
use App\Entity\UserCredential;
use App\Model\AuthLog\AuthLogEventType;
use App\Model\User\Role;
use App\Model\User\UserId;
use App\Projection\Table;
use App\Security\UserProvider;
use App\Tests\UsesFaker;
use Carbon\CarbonImmutable;
use Doctrine\DBAL\Connection;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\ORM\Tools\SchemaTool;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\BrowserKit\Cookie;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\Security\Csrf\SameOriginCsrfTokenManager;
use Xm\SymfonyBundle\Util\Json;

/**
 * Entries for users that have been deleted, read from the database as they're what Doctrine can't load.
 */
class AuthLogDeletedUserFunctionalTest extends WebTestCase
{
    use UsesFaker;

    private const string FIELDS = 'eventType email user { userId email } impersonatedUser { userId email }';

    private KernelBrowser $client;
    private Connection $connection;

    #[\Override]
    protected function setUp(): void
    {
        $this->client = self::createClient();
        // keeps the mocked services & the transaction between requests
        $this->client->disableReboot();
        $this->loginAdmin();

        $entityManager = self::getContainer()->get(EntityManagerInterface::class);
        // the other way is deprecated
        $entityManager->getConfiguration()->setUseSchemaEditorApi(true);
        $this->connection = $entityManager->getConnection();
        // rolled back after, including the tables
        $this->connection->beginTransaction();
        foreach (new SchemaTool($entityManager)->getCreateSchemaSql([
            $entityManager->getClassMetadata(User::class),
            $entityManager->getClassMetadata(UserCredential::class),
            $entityManager->getClassMetadata(AuthLog::class),
        ]) as $sql) {
            $this->connection->executeStatement($sql);
        }
    }

    #[\Override]
    protected function tearDown(): void
    {
        $this->connection->rollBack();

        parent::tearDown();
    }

    public function testList(): void
    {
        $user = $this->insertUser();
        $this->insertAuthLog(AuthLogEventType::LOGIN, UserId::fromString($user['userId']), null, $user['email']);
        $deletedUserId = $this->faker()->userId();
        $deletedEmail = $this->faker()->email();
        // twice, as both have the same lazy object
        $this->insertAuthLog(AuthLogEventType::LOGIN, $deletedUserId, null, $deletedEmail);
        $this->insertAuthLog(AuthLogEventType::LOGIN, $deletedUserId, null, $deletedEmail);

        $result = $this->query('{ AuthLogs { '.self::FIELDS.' } }');

        $this->assertArrayNotHasKey('errors', $result);
        $deletedEntry = [
            'eventType'        => 'LOGIN',
            'email'            => $deletedEmail,
            'user'             => null,
            'impersonatedUser' => null,
        ];
        $this->assertEqualsCanonicalizing(
            [
                ['eventType' => 'LOGIN', 'email' => $user['email'], 'user' => $user, 'impersonatedUser' => null],
                $deletedEntry,
                $deletedEntry,
            ],
            $result['data']['AuthLogs'],
        );
    }

    public function testDeletedImpersonatedUser(): void
    {
        $admin = $this->insertUser();
        $email = $this->faker()->email();
        $authLogId = $this->insertAuthLog(
            AuthLogEventType::IMPERSONATION_STARTED,
            UserId::fromString($admin['userId']),
            $this->faker()->userId(),
            $email,
        );

        $result = $this->query(\sprintf('{ AuthLog(authLogId: "%s") { %s } }', $authLogId, self::FIELDS));

        $this->assertArrayNotHasKey('errors', $result);
        $this->assertSame(
            [
                'eventType'        => 'IMPERSONATION_STARTED',
                'email'            => $email,
                'user'             => $admin,
                'impersonatedUser' => null,
            ],
            $result['data']['AuthLog'],
        );
    }

    /**
     * @return array{userId: string, email: string}
     */
    private function insertUser(): array
    {
        $user = ['userId' => $this->faker()->userId()->toString(), 'email' => $this->faker()->email()];
        $this->connection->insert(Table::USER, [
            'user_id'     => $user['userId'],
            'email'       => $user['email'],
            'verified'    => 1,
            'active'      => 1,
            'roles'       => Json::encode([Role::ROLE_USER->value]),
            'login_count' => 0,
        ]);

        return $user;
    }

    private function insertAuthLog(
        AuthLogEventType $eventType,
        UserId $userId,
        ?UserId $impersonatedUserId,
        string $email,
    ): string {
        $authLogId = $this->faker()->uuid();
        $this->connection->insert(Table::AUTH_LOG, [
            'auth_log_id'          => $authLogId,
            'event_type'           => $eventType->value,
            'user_id'              => $userId->toString(),
            'impersonated_user_id' => $impersonatedUserId?->toString(),
            'email'                => $email,
            'ip_address'           => $this->faker()->ipv4(),
            'occurred_at'          => CarbonImmutable::now()->toDateTimeString(),
        ]);

        return $authLogId;
    }

    private function loginAdmin(): void
    {
        $user = new User();
        $reflection = new \ReflectionClass(User::class);
        $reflection->getProperty('userId')->setValue($user, $this->faker()->userId()->uuid());
        $reflection->getProperty('email')->setValue($user, $this->faker()->email());
        $reflection->getProperty('active')->setValue($user, true);
        $reflection->getProperty('verified')->setValue($user, true);
        $reflection->getProperty('roles')->setValue($user, [Role::ROLE_ADMIN->value]);

        // the firewall refreshes the user from the read model on each request
        $userProvider = \Mockery::mock(UserProvider::class);
        $userProvider->shouldReceive('refreshUser')->andReturn($user);
        $userProvider->shouldReceive('supportsClass')->andReturnTrue();
        self::getContainer()->set(UserProvider::class, $userProvider);

        $this->client->loginUser($user);
    }

    /**
     * @return array<string, mixed>
     */
    private function query(string $query): array
    {
        // a token & cookie like csrfToken() in csrf.js makes
        $token = base64_encode(random_bytes(intdiv(SameOriginCsrfTokenManager::TOKEN_MIN_LENGTH, 4) * 3));
        $this->client->getCookieJar()->set(new Cookie('csrf-token_'.$token, 'csrf-token', null, '/', 'localhost'));

        $this->client->request(
            Request::METHOD_POST,
            '/graphql',
            server: [
                'CONTENT_TYPE'    => 'application/json',
                'HTTP_ORIGIN'     => 'http://localhost',
                'HTTP_CSRF_TOKEN' => $token,
            ],
            content: Json::encode(['query' => $query]),
        );

        $this->assertResponseIsSuccessful();

        return Json::decode($this->client->getResponse()->getContent());
    }
}
