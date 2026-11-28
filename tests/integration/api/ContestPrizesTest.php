<?php

namespace ErnestDefoe\Giveaways\Tests\integration\api;

use Carbon\Carbon;
use ErnestDefoe\Giveaways\Console\DrawDueCommand;
use ErnestDefoe\Giveaways\GiveawayWinner;
use ErnestDefoe\Rosette\Contest;
use ErnestDefoe\Rosette\Event\ContestFinalized;
use Flarum\Group\Group;
use Flarum\Testing\integration\RetrievesAuthorizedUsers;
use Flarum\Testing\integration\TestCase;
use Flarum\User\User;
use Illuminate\Contracts\Events\Dispatcher;
use PHPUnit\Framework\Attributes\Test;
use Symfony\Component\Console\Input\ArrayInput;
use Symfony\Component\Console\Output\BufferedOutput;

/**
 * Giveaways as Rosette contest prizes: only an organiser who may run the
 * contest AND attach prizes links one; it is paid on ContestFinalized only,
 * once; the contest is shown only to viewers who can see it.
 *
 * Users: 2 organiser (runs contests, may attach prizes), 3 ana, 4 ben, 5 cleo,
 * 6 rival (runs contests, may NOT attach prizes).
 */
class ContestPrizesTest extends TestCase
{
    use RetrievesAuthorizedUsers;
    use FlattensJsonApi;

    protected function setUp(): void
    {
        parent::setUp();
        $this->extension('ernestdefoe-giveaways', 'ernestdefoe-rosette');

        $users = [];
        foreach ([2 => 'organiser', 3 => 'ana', 4 => 'ben', 5 => 'cleo', 6 => 'rival'] as $id => $name) {
            $users[] = ['id' => $id, 'username' => $name, 'email' => "$name@machine.local", 'is_email_confirmed' => 1, 'joined_at' => Carbon::now()->subYear()];
        }
        $now = Carbon::now();
        $this->prepareDatabase([
            User::class => $users,
            'groups' => [
                ['id' => 10, 'name_singular' => 'Organiser', 'name_plural' => 'Organisers'],
                ['id' => 11, 'name_singular' => 'Prize giver', 'name_plural' => 'Prize givers'],
            ],
            'group_user' => [
                ...array_map(fn ($id) => ['user_id' => $id, 'group_id' => Group::MEMBER_ID], [2, 3, 4, 5, 6]),
                ['user_id' => 2, 'group_id' => 10], ['user_id' => 6, 'group_id' => 10], ['user_id' => 2, 'group_id' => 11],
            ],
            'group_permission' => [
                ['permission' => 'giveaways.enter', 'group_id' => Group::MEMBER_ID],
                ['permission' => 'giveaways.create', 'group_id' => 10],
                ['permission' => 'rosette.run', 'group_id' => 10],
                ['permission' => 'rosette.prizes', 'group_id' => 11],
            ],
            'discussions' => [
                ['id' => 1, 'slug' => 'winter-jam', 'title' => 'Winter Jam', 'user_id' => 2, 'created_at' => $now, 'first_post_id' => 1, 'comment_count' => 1, 'is_private' => 0],
                ['id' => 2, 'slug' => 'rival-jam', 'title' => 'Rival Jam', 'user_id' => 6, 'created_at' => $now, 'first_post_id' => 2, 'comment_count' => 1, 'is_private' => 0],
                ['id' => 3, 'slug' => 'staff-jam', 'title' => 'Staff Jam', 'user_id' => 1, 'created_at' => $now, 'first_post_id' => 3, 'comment_count' => 1, 'is_private' => 0, 'hidden_at' => $now],
            ],
            'posts' => [
                ['id' => 1, 'discussion_id' => 1, 'number' => 1, 'user_id' => 2, 'type' => 'comment', 'content' => '<t><p>Rules</p></t>', 'created_at' => $now],
                ['id' => 2, 'discussion_id' => 2, 'number' => 1, 'user_id' => 6, 'type' => 'comment', 'content' => '<t><p>Rules</p></t>', 'created_at' => $now],
                ['id' => 3, 'discussion_id' => 3, 'number' => 1, 'user_id' => 1, 'type' => 'comment', 'content' => '<t><p>Rules</p></t>', 'created_at' => $now],
            ],
        ]);
    }

    /** A published contest whose judging ends in three days. */
    private function contest(int $discussionId, int $owner): int
    {
        $now = Carbon::now();

        return (int) $this->database()->table('rosette_contests')->insertGetId([
            'discussion_id' => $discussionId, 'user_id' => $owner, 'kind' => 'jam', 'published_at' => $now, 'theme' => 'Light',
            'opens_at' => $now->copy()->subHour(), 'submissions_close_at' => $now->copy()->addDay(), 'judging_close_at' => $now->copy()->addDays(3),
            'entry_types' => 'link', 'team_size' => 3, 'entries_per_member' => 1, 'format' => 'community', 'community_style' => 'ratings',
            'min_ratings' => 1, 'require_open' => false, 'hide_entrants' => true, 'created_at' => $now, 'updated_at' => $now,
        ]);
    }

    /** @param array<int, int|null> $entries owner => place (null: no place), plus an optional disqualified one */
    private function entries(int $contestId, array $entries, ?int $disqualified = null): void
    {
        $now = Carbon::now();
        foreach ($entries + ($disqualified ? [$disqualified => null] : []) as $user => $place) {
            $this->database()->table('rosette_entries')->insert([
                'contest_id' => $contestId, 'user_id' => $user, 'type' => 'link', 'url' => 'https://example.com/'.$user, 'title' => "Game $user",
                'approved_at' => $now, 'disqualified_at' => $user === $disqualified ? $now : null, 'placement' => $place, 'created_at' => $now, 'updated_at' => $now,
            ]);
        }
    }

    private function call(string $method, string $path, ?int $actor, ?array $json = null): array
    {
        $response = $this->send($this->request($method, $path, ($actor ? ['authenticatedAs' => $actor] : []) + ($json !== null ? ['json' => $json] : [])));

        return [$response->getStatusCode(), $this->flat(json_decode((string) $response->getBody(), true))];
    }

    private function giveaway(int $actor, array $attributes): array
    {
        return $this->call('POST', '/api/giveaways', $actor, ['data' => ['type' => 'giveaways', 'attributes' => $attributes + [
            'title' => 'Jam prize', 'prize' => 'A game key', 'endsAt' => Carbon::now()->addWeek()->toIso8601String(),
        ]]]);
    }

    private function finalize(int $contestId): void
    {
        $this->database()->table('rosette_contests')->where('id', $contestId)->update(['final_at' => Carbon::now()]);
        $this->app()->getContainer()->make(Dispatcher::class)->dispatch(new ContestFinalized(Contest::query()->findOrFail($contestId)));
    }

    /** @return array<int, int> user id => position */
    private function winners(int $giveawayId): array
    {
        return GiveawayWinner::query()->where('giveaway_id', $giveawayId)->orderBy('position')->pluck('position', 'user_id')->map(fn ($p) => (int) $p)->all();
    }

    #[Test]
    public function only_an_organiser_who_may_attach_prizes_links_a_giveaway_and_only_to_their_own_running_contest()
    {
        $mine = $this->contest(1, 2);
        $rivals = $this->contest(2, 6);

        // The form lists only contests the actor may attach a prize to.
        $choices = $this->call('GET', '/api/giveaways/contest-choices', 2)[1]['meta']['contests'];
        $this->assertSame([$mine], array_column($choices, 'id'));
        $this->assertSame('Winter Jam', $choices[0]['title']);
        $this->assertSame([], $this->call('GET', '/api/giveaways/contest-choices', 6)[1]['meta']['contests']);

        // The rival runs a contest but may not attach prizes; the organiser can't use the rival's contest.
        $this->assertSame(422, $this->giveaway(6, ['contestId' => $rivals])[0]);
        $this->assertSame(422, $this->giveaway(2, ['contestId' => $rivals])[0]);
        $this->assertSame(422, $this->giveaway(2, ['contestId' => 999])[0]);
        $this->assertSame(422, $this->giveaway(2, ['contestId' => $mine, 'contestMode' => 'prize', 'contestPlaces' => '0'])[0]);
        $this->assertSame(422, $this->giveaway(2, ['contestId' => $mine, 'contestMode' => 'lottery'])[0]);

        [$status, $body] = $this->giveaway(2, ['contestId' => $mine, 'contestMode' => 'prize', 'contestPlaces' => '1-2']);
        $this->assertSame(201, $status, json_encode($body));
        $id = (int) $body['data']['id'];
        // It ends when the contest's results are final: judging close + review window.
        $contest = Contest::query()->findOrFail($mine);
        $this->assertSame($contest->finalAt()->toIso8601String(), $body['data']['endsAt']);

        // Won in the contest: no entering here, no early draw, and the scheduler leaves it alone.
        [$status] = $this->call('POST', "/api/giveaways/$id/enter", 3);
        $this->assertSame(422, $status);
        $this->assertSame(422, $this->call('POST', "/api/giveaways/$id/draw", 2)[0]);
        $this->assertFalse($this->call('GET', "/api/giveaways/$id", 2)[1]['data']['canDraw'], 'no Draw now button');
        $this->database()->table('giveaways')->where('id', $id)->update(['ends_at' => Carbon::now()->subDay()]);
        $this->app()->getContainer()->make(DrawDueCommand::class)->run(new ArrayInput([]), new BufferedOutput());
        $this->assertSame('active', $this->database()->table('giveaways')->where('id', $id)->value('status'));

        // A finalized contest takes no new prizes.
        $this->finalize($mine);
        $this->assertSame(422, $this->giveaway(2, ['contestId' => $mine])[0]);
    }

    #[Test]
    public function a_prize_pays_the_places_it_covers_once_on_contest_finalized()
    {
        $contest = $this->contest(1, 2);
        // Ana and Ben tie for 1st, Cleo is 3rd; the organiser's own entry placed nowhere.
        $this->entries($contest, [3 => 1, 4 => 1, 5 => 3, 2 => null]);
        $id = (int) $this->giveaway(2, ['contestId' => $contest, 'contestMode' => 'prize', 'contestPlaces' => '1-2'])[1]['data']['id'];
        $third = (int) $this->giveaway(2, ['title' => 'Bronze', 'contestId' => $contest, 'contestMode' => 'prize', 'contestPlaces' => '3'])[1]['data']['id'];

        $this->finalize($contest);
        // Ties share 1st: both win places 1-2; 3rd place wins only the bronze prize.
        $this->assertSame([3 => 1, 4 => 2], $this->winners($id));
        $this->assertSame([5 => 1], $this->winners($third));
        $this->assertSame('drawn', $this->database()->table('giveaways')->where('id', $id)->value('status'));
        $this->assertNull($this->database()->table('giveaways')->where('id', $id)->value('draw_seed'), 'nothing left to chance');
        // Winners are told.
        $this->assertSame(1, $this->database()->table('notifications')->where('user_id', 3)->where('type', 'giveawayWon')->count());

        // The event fires again (a retried job): nothing is paid twice.
        $this->app()->getContainer()->make(Dispatcher::class)->dispatch(new ContestFinalized(Contest::query()->findOrFail($contest)));
        $this->assertSame([3 => 1, 4 => 2], $this->winners($id));
    }

    #[Test]
    public function a_raffle_draws_among_live_entrants_with_a_verifiable_seed()
    {
        $contest = $this->contest(1, 2);
        // Cleo's entry was disqualified: she is not in the raffle.
        $this->entries($contest, [3 => 1, 4 => null], 5);
        $id = (int) $this->giveaway(2, ['contestId' => $contest, 'contestMode' => 'raffle', 'winnerCount' => 1])[1]['data']['id'];

        $this->finalize($contest);
        $this->assertSame([3, 4], $this->database()->table('giveaway_entries')->where('giveaway_id', $id)->orderBy('user_id')->pluck('user_id')->map(fn ($u) => (int) $u)->all());
        $winners = array_keys($this->winners($id));
        $this->assertCount(1, $winners);
        $this->assertContains($winners[0], [3, 4]);
        $this->assertNotNull($this->database()->table('giveaways')->where('id', $id)->value('draw_seed'));
    }

    #[Test]
    public function the_contest_is_named_only_to_viewers_who_can_see_it()
    {
        $public = $this->contest(1, 2);
        $hidden = $this->contest(3, 1);
        $a = (int) $this->giveaway(2, ['contestId' => $public, 'contestMode' => 'prize', 'contestPlaces' => '1'])[1]['data']['id'];
        $b = (int) $this->giveaway(1, ['contestId' => $hidden, 'contestMode' => 'raffle'])[1]['data']['id'];

        $seen = $this->call('GET', "/api/giveaways/$a", null)[1]['data'];
        $this->assertSame('Winter Jam', $seen['contest']['title']);
        $this->assertSame([1], $seen['contest']['places']);
        $this->assertArrayNotHasKey('contestLink', $seen, 'the edit values are for managers');

        // A hidden contest's giveaway doesn't name it to a member, but does to the admin.
        $member = $this->call('GET', "/api/giveaways/$b", 3)[1]['data']['contest'];
        $this->assertNull($member['title']);
        $this->assertNull($member['id']);
        $this->assertSame('raffle', $member['mode'], 'still a contest prize, so no Enter button');
        $admin = $this->call('GET', "/api/giveaways/$b", 1)[1]['data'];
        $this->assertSame('Staff Jam', $admin['contest']['title']);
        $this->assertSame($hidden, $admin['contestLink']['id']);
    }
}
