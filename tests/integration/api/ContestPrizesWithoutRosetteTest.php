<?php

namespace ErnestDefoe\Giveaways\Tests\integration\api;

use Carbon\Carbon;
use Flarum\Testing\integration\RetrievesAuthorizedUsers;
use Flarum\Testing\integration\TestCase;
use PHPUnit\Framework\Attributes\Test;

/** Without Rosette, no contests are offered and linking one is refused. */
class ContestPrizesWithoutRosetteTest extends TestCase
{
    use RetrievesAuthorizedUsers;

    protected function setUp(): void
    {
        parent::setUp();
        $this->extension('ernestdefoe-giveaways');
    }

    #[Test]
    public function contest_prizes_need_rosette()
    {
        $choices = $this->send($this->request('GET', '/api/giveaways/contest-choices', ['authenticatedAs' => 1]));
        $this->assertSame([], json_decode((string) $choices->getBody(), true)['meta']['contests']);

        $response = $this->send($this->request('POST', '/api/giveaways', ['authenticatedAs' => 1, 'json' => ['data' => ['type' => 'giveaways', 'attributes' => [
            'title' => 'Prize', 'prize' => 'A key', 'endsAt' => Carbon::now()->addWeek()->toIso8601String(), 'contestId' => 1,
        ]]]]));
        $this->assertSame(422, $response->getStatusCode());
    }
}
