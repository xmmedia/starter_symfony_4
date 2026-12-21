<?php

declare(strict_types=1);

namespace App\Tests;

use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\HttpFoundation\Request;

class SeoTagsFunctionalTest extends WebTestCase
{
    use UsesFaker;

    #[DataProvider('publicUrlProvider')]
    public function testPublicPageHasCanonicalLink(string $url): void
    {
        $client = self::createClient();
        $client->request(Request::METHOD_GET, $url.'?'.$this->faker()->word().'='.$this->faker()->word());

        $this->assertResponseIsSuccessful();
        $this->assertSelectorCount(1, 'link[rel="canonical"]');
        $this->assertSame(
            'http://localhost'.$url,
            $client->getCrawler()->filter('link[rel="canonical"]')->attr('href'),
        );
    }

    public static function publicUrlProvider(): \Generator
    {
        yield ['/'];
        yield ['/login'];
        yield ['/recover/initiate'];
    }

    #[DataProvider('otherUrlProvider')]
    public function testOtherPageHasNoCanonicalLink(string $url): void
    {
        $client = self::createClient();
        $client->request(Request::METHOD_GET, $url);

        $this->assertResponseIsSuccessful();
        $this->assertSelectorNotExists('link[rel="canonical"]');
    }

    public function testRecoverRedirectsPermanentlyToInitiate(): void
    {
        $client = self::createClient();
        $client->request(Request::METHOD_GET, '/recover');

        $this->assertResponseRedirects('http://localhost/recover/initiate', 301);
    }

    #[DataProvider('tokenUrlProvider')]
    public function testTokenPageIsNoIndex(string $url): void
    {
        $client = self::createClient();
        $client->request(Request::METHOD_GET, $url);

        $this->assertResponseIsSuccessful();
        $this->assertSelectorExists('meta[name="robots"][content="noindex"]');
    }

    public static function tokenUrlProvider(): \Generator
    {
        yield ['/recover/reset'];
        yield ['/activate'];
        yield ['/verify'];
    }

    #[DataProvider('publicUrlProvider')]
    public function testPublicPageIsIndexable(string $url): void
    {
        $client = self::createClient();
        $client->request(Request::METHOD_GET, $url);

        $this->assertResponseIsSuccessful();
        $this->assertSelectorNotExists('meta[name="robots"]');
    }

    public static function otherUrlProvider(): \Generator
    {
        yield ['/recover/reset'];
        yield ['/activate'];
        yield ['/verify'];
    }
}
