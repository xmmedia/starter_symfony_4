<?php

declare(strict_types=1);

namespace App\Tests\Infrastructure\Service;

use App\Infrastructure\Service\UrlGenerator;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;

/**
 * The links in emails, through the app's real routes. UrlGeneratorTest mocks the router, so it can't tell when a link
 * goes to a route that's been renamed or to a path the app doesn't have, & nobody clicks them while developing.
 * Add a test here for each link added to UrlGenerator, with the path of its page's route in the frontend router.
 */
class UrlGeneratorRoutesTest extends KernelTestCase
{
    public function testTheProfileIsTheProfilePage(): void
    {
        $this->assertSame('/profile', $this->pathOf(self::getContainer()->get(UrlGenerator::class)->profile()));
    }

    private function pathOf(string $url): string
    {
        $this->assertStringStartsWith('http', $url, 'emails need an absolute URL');

        return (string) parse_url($url, \PHP_URL_PATH);
    }
}
