<?php

declare(strict_types=1);

namespace App\Tests\Security;

use App\Entity\User;
use App\Model\User\Role;
use App\Security\UserProvider;
use App\Tests\UsesFaker;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\HttpFoundation\Request;
use Xm\SymfonyBundle\Util\Json;

/**
 * Logout is CSRF protected with a stateless token: the link passes the cookie name as the token
 * (logoutUrl in csrf.js) & Symfony checks the request came from the same site.
 */
class LogoutFunctionalTest extends WebTestCase
{
    use UsesFaker;

    private KernelBrowser $client;

    private User $user;

    #[\Override]
    protected function setUp(): void
    {
        $this->client = self::createClient();
        // keeps the mocked user provider set in the container between requests
        $this->client->disableReboot();

        $this->user = new User();
        $reflection = new \ReflectionClass(User::class);
        $reflection->getProperty('userId')->setValue($this->user, $this->faker()->userId()->uuid());
        $reflection->getProperty('email')->setValue($this->user, $this->faker()->email());
        $reflection->getProperty('active')->setValue($this->user, true);
        $reflection->getProperty('verified')->setValue($this->user, true);
        $reflection->getProperty('roles')->setValue($this->user, [Role::ROLE_USER->value]);

        // the firewall refreshes the user from the read model on each request
        $userProvider = \Mockery::mock(UserProvider::class);
        $userProvider->shouldReceive('refreshUser')->andReturn($this->user);
        $userProvider->shouldReceive('supportsClass')->andReturnTrue();
        self::getContainer()->set(UserProvider::class, $userProvider);

        $this->client->loginUser($this->user);
    }

    public static function sameSiteProvider(): \Generator
    {
        yield 'Sec-Fetch-Site' => [['HTTP_SEC_FETCH_SITE' => 'same-origin']];
        yield 'Referer, from a browser without Sec-Fetch-Site' => [['HTTP_REFERER' => 'http://localhost/profile']];
    }

    /**
     * @param array<string, string> $server
     */
    #[DataProvider('sameSiteProvider')]
    public function testLogoutFromSameSite(array $server): void
    {
        $this->client->request(Request::METHOD_GET, '/logout?_csrf_token=csrf-token', server: $server);

        $this->assertResponseRedirects('/');
        $this->assertNull($this->signedInUserId());
    }

    public static function rejectedProvider(): \Generator
    {
        yield 'no token' => ['/logout', ['HTTP_SEC_FETCH_SITE' => 'same-origin']];
        yield 'from another site' => ['/logout?_csrf_token=csrf-token', ['HTTP_SEC_FETCH_SITE' => 'cross-site']];
        yield 'from another site, by Referer' => [
            '/logout?_csrf_token=csrf-token',
            ['HTTP_REFERER' => 'https://example.com/'],
        ];
        yield 'no origin info' => ['/logout?_csrf_token=csrf-token', []];
    }

    /**
     * @param array<string, string> $server
     */
    #[DataProvider('rejectedProvider')]
    public function testLogoutRejected(string $url, array $server): void
    {
        $this->client->request(Request::METHOD_GET, $url, server: $server);

        $this->assertResponseStatusCodeSame(403);
        $this->assertSame($this->user->userId()->toString(), $this->signedInUserId());
    }

    private function signedInUserId(): ?string
    {
        $this->client->request(Request::METHOD_GET, '/session-info');

        return Json::decode($this->client->getResponse()->getContent())['userId'];
    }
}
