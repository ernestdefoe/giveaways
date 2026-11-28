<?php

namespace ErnestDefoe\Giveaways\Contests;

use Carbon\Carbon;
use Flarum\Foundation\ValidationException;
use Flarum\Locale\TranslatorInterface;
use Flarum\User\User;

/**
 * Giveaways as contest prizes. This default is what a forum without Rosette
 * gets: no contests to pick, and linking is refused. While Rosette is enabled,
 * RosetteProvider swaps in RosetteLinks.
 */
class ContestLinks
{
    public function __construct(protected readonly TranslatorInterface $translator)
    {
    }

    /**
     * Contests the actor may attach a prize to: id, title, kind.
     *
     * @return list<array{id: int, title: string, kind: string}>
     */
    public function choices(User $actor): array
    {
        return [];
    }

    /**
     * Checks the actor may make a giveaway a prize of this contest (they can
     * see it, run it, may attach prizes, and it isn't final yet), or throws.
     * Returns when the contest's results are expected to be final.
     */
    public function check(User $actor, int $contestId): ?Carbon
    {
        throw new ValidationException(['contestId' => $this->translator->trans('ernestdefoe-giveaways.api.contests.unavailable')]);
    }

    /**
     * The contest as this viewer may see it on the giveaway page: its title
     * and address, or null if they can't see the contest.
     *
     * @return array{id: int, title: string, slug: string}|null
     */
    public function summary(int $contestId, User $viewer): ?array
    {
        return null;
    }

    /**
     * "1, 2-3" → [1, 2, 3]: the places a prize pays, 1 to 50, or null if it
     * names none.
     *
     * @return list<int>|null
     */
    public static function places(mixed $value): ?array
    {
        $places = [];
        foreach (preg_split('/[\s,]+/', trim((string) $value)) ?: [] as $part) {
            if ($part === '') {
                continue;
            }
            if (! preg_match('/^(\d{1,2})(?:-(\d{1,2}))?$/', $part, $m)) {
                return null;
            }
            $from = (int) $m[1];
            $to = isset($m[2]) ? (int) $m[2] : $from;
            if ($from < 1 || $to > 50 || $to < $from) {
                return null;
            }
            $places = array_merge($places, range($from, $to));
        }
        $places = array_values(array_unique($places));
        sort($places);

        return $places ?: null;
    }
}
