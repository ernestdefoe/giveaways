<?php

namespace ErnestDefoe\Giveaways\Contests;

use Carbon\Carbon;
use ErnestDefoe\Rosette\Contest;
use Flarum\Foundation\ValidationException;
use Flarum\User\User;

/**
 * Contest prizes while Rosette is enabled. Linking mirrors Rosette's own
 * prizes: the organiser must be able to edit the contest AND hold Rosette's
 * separate "Attach prizes" permission, so an organiser can't route a prize
 * to a second account of their own.
 */
class RosetteLinks extends ContestLinks
{
    private const ATTACH = 'rosette.prizes';

    public function choices(User $actor): array
    {
        if ($actor->isGuest() || ! $actor->hasPermission(self::ATTACH)) {
            return [];
        }

        return Contest::query()->whereVisibleTo($actor)->whereNull('final_at')->with('discussion')->orderByDesc('id')->limit(50)->get()
            ->filter(fn (Contest $c) => $c->discussion && $actor->can('edit', $c))
            ->map(fn (Contest $c) => ['id' => (int) $c->id, 'title' => (string) $c->discussion->title, 'kind' => (string) $c->kind])
            ->values()->all();
    }

    public function check(User $actor, int $contestId): ?Carbon
    {
        $t = fn (string $key) => $this->translator->trans("ernestdefoe-giveaways.api.contests.$key");
        $contest = Contest::query()->whereVisibleTo($actor)->find($contestId);
        if (! $contest instanceof Contest) {
            throw new ValidationException(['contestId' => $t('not_found')]);
        }
        if (! $actor->hasPermission(self::ATTACH) || ! $actor->can('edit', $contest)) {
            throw new ValidationException(['contestId' => $t('not_yours')]);
        }
        if ($contest->final_at !== null) {
            throw new ValidationException(['contestId' => $t('final')]);
        }

        return $contest->finalAt();
    }

    public function summary(int $contestId, User $viewer): ?array
    {
        $contest = Contest::query()->whereVisibleTo($viewer)->with('discussion')->find($contestId);
        if (! $contest instanceof Contest || ! $contest->discussion) {
            return null;
        }

        return ['id' => (int) $contest->id, 'title' => (string) $contest->discussion->title, 'slug' => $contest->discussion->id.'-'.$contest->discussion->slug];
    }
}
