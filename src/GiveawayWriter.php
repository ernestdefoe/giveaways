<?php

namespace ErnestDefoe\Giveaways;

use Carbon\Carbon;
use Carbon\Exceptions\InvalidFormatException;
use ErnestDefoe\Giveaways\Contests\ContestLinks;
use ErnestDefoe\Giveaways\Sponsors\Sponsor;
use Flarum\Foundation\ValidationException;
use Flarum\Locale\TranslatorInterface;
use Flarum\User\User;

/**
 * Creating (needs giveaways.create) and editing (a manager, or the author)
 * a giveaway, from the form's attributes, for GiveawayResource. Everything
 * the form sends is checked here.
 */
class GiveawayWriter
{
    public function __construct(protected TranslatorInterface $translator, protected RichText $rich, protected ContestLinks $contests)
    {
    }

    /** @param array<string, mixed> $attrs */
    public function save(?Giveaway $g, array $attrs, User $actor): Giveaway
    {
        $actor->assertRegistered();
        $id = $g?->id;

        if ($g) {
            $this->assertCanManage($actor, $g);
        } else {
            $actor->assertCan('giveaways.create');
            $g = new Giveaway();
            $g->user_id = $actor->id;
            // A draft is seen only by its maker until it is published — by hand,
            // or by posting the post it was made in (see PublishFromPost).
            $g->status = ! empty($attrs['draft']) ? 'draft' : 'active';
        }

        $errors = [];

        // What decided the draw, as it stood before this edit (see below).
        $before = $id ? $this->drawTerms($g) : null;
        $beforeEnds = $id ? $g->ends_at?->copy() : null;

        $this->basics($g, $attrs, $actor, $errors);
        $this->settings($g, $attrs, $errors);
        $this->checks($g, $attrs, $actor, $before, $beforeEnds, $errors);
        $this->contest($g, $attrs, $actor, $errors);

        if ($errors) {
            throw new ValidationException($errors);
        }

        if (! $g->slug || array_key_exists('title', $attrs)) {
            $g->slug = Slugs::unique(Giveaway::class, $g->title, $g->id);
        }
        if (! $id) {
            $g->created_at = Carbon::now();
        }
        $g->updated_at = Carbon::now();
        $g->save();

        return $g;
    }

    /**
     * Title, prize, dates, text, cover and winners; then sponsor and category.
     *
     * @param array<string, mixed> $attrs
     * @param array<string, string> $errors
     */
    private function basics(Giveaway $g, array $attrs, User $actor, array &$errors): void
    {
        $id = $g->exists ? $g->id : null;

        if (array_key_exists('title', $attrs) || ! $id) {
            $title = trim((string) ($attrs['title'] ?? ''));
            $title === '' ? $errors['title'] = $this->translator->trans('ernestdefoe-giveaways.api.title_required') : $g->title = mb_substr($title, 0, 255);
        }
        if (array_key_exists('prize', $attrs) || ! $id) {
            $prize = trim((string) ($attrs['prize'] ?? ''));
            $prize === '' ? $errors['prize'] = $this->translator->trans('ernestdefoe-giveaways.api.prize_required') : $g->prize = mb_substr($prize, 0, 255);
        }
        if (array_key_exists('endsAt', $attrs) || ! $id) {
            $ends = $this->date($attrs['endsAt'] ?? null);
            if (! $ends) {
                $errors['endsAt'] = $this->translator->trans('ernestdefoe-giveaways.api.ends_required');
            } elseif (! $id && $ends->isPast()) {
                $errors['endsAt'] = $this->translator->trans('ernestdefoe-giveaways.api.ends_future');
            } else {
                $g->ends_at = $ends;
            }
        }
        if (array_key_exists('startsAt', $attrs)) {
            // Empty means "open now"; anything else must be a readable date,
            // or the giveaway would silently open straight away.
            $starts = $this->date($attrs['startsAt']);
            $blank = $attrs['startsAt'] === null || $attrs['startsAt'] === '';
            $starts || $blank ? $g->starts_at = $starts : $errors['startsAt'] = $this->translator->trans('ernestdefoe-giveaways.api.starts_invalid');
        }
        // Parsed by the forum's formatter, like a post, so links, lists and
        // emphasis work and nothing unsafe gets through.
        if (array_key_exists('description', $attrs)) {
            $g->description = $this->rich->store((string) $attrs['description'], $g, $actor);
        }
        if (array_key_exists('rules', $attrs)) {
            $g->rules = $this->rich->store((string) $attrs['rules'], $g, $actor);
        }
        if (array_key_exists('coverUrl', $attrs)) {
            $g->cover_url = $this->url($attrs['coverUrl']);
        }
        if (array_key_exists('winnerCount', $attrs)) {
            $g->winner_count = max(1, min(100, (int) $attrs['winnerCount']));
        }
        $this->sponsorAndCategory($g, $attrs, $actor);
    }

    /**
     * A Rosette contest's prize: `contestId` (null unlinks), `contestMode`
     * ("prize" pays `contestPlaces`, "raffle" draws among the entrants).
     * ContestLinks decides who may link which contest. Only while the
     * giveaway is still running, and never a calendar's draw. Its end becomes
     * the contest's: it is paid when the contest's results are final.
     *
     * @param array<string, mixed> $attrs
     * @param array<string, string> $errors
     */
    private function contest(Giveaway $g, array $attrs, User $actor, array &$errors): void
    {
        if (! array_key_exists('contestId', $attrs)) {
            return;
        }
        $t = fn (string $key) => $this->translator->trans("ernestdefoe-giveaways.api.contests.$key");
        if ($g->exists && ! in_array($g->status, ['active', 'draft'], true)) {
            $errors['contestId'] = $t('locked');

            return;
        }
        if (! $attrs['contestId']) {
            $g->contest_id = $g->contest_mode = $g->contest_places = null;

            return;
        }
        if ($g->calendar_id) {
            $errors['contestId'] = $t('calendar');

            return;
        }

        $mode = $attrs['contestMode'] ?? 'prize';
        $places = ContestLinks::places($attrs['contestPlaces'] ?? '1');
        if (! in_array($mode, ['prize', 'raffle'], true)) {
            $errors['contestMode'] = $t('mode');
        } elseif ($mode === 'prize' && $places === null) {
            $errors['contestPlaces'] = $t('places');
        }
        if ($errors) {
            return;
        }

        $finalAt = $this->contests->check($actor, (int) $attrs['contestId']);
        $g->contest_id = (int) $attrs['contestId'];
        $g->contest_mode = $mode;
        $g->contest_places = $mode === 'prize' ? implode(',', $places ?? []) : null;
        if ($finalAt) {
            $g->ends_at = $finalAt;
        }
    }

    /**
     * The sponsor (managers only) and the category, each only if it exists.
     *
     * @param array<string, mixed> $attrs
     */
    private function sponsorAndCategory(Giveaway $g, array $attrs, User $actor): void
    {
        // Only managers attach a sponsor: it's a promise to the sponsor about where its name appears.
        if (array_key_exists('sponsorId', $attrs) && $actor->hasPermission('giveaways.manage')) {
            $sid = $attrs['sponsorId'] ? (int) $attrs['sponsorId'] : null;
            $g->sponsor_id = ($sid && Sponsor::query()->whereKey($sid)->exists()) ? $sid : null;
        }
        if (array_key_exists('categoryId', $attrs)) {
            $cid = $attrs['categoryId'] ? (int) $attrs['categoryId'] : null;
            $g->category_id = ($cid && GiveawayCategory::whereKey($cid)->exists()) ? $cid : null;
        }
    }

    /**
     * Entry-method, eligibility, claim and skill-question settings.
     *
     * @param array<string, mixed> $attrs
     * @param array<string, string> $errors
     */
    private function settings(Giveaway $g, array $attrs, array &$errors): void
    {
        $s = $g->settingsArray();
        foreach (['postBonus' => 'post_bonus', 'minPosts' => 'min_posts', 'minAgeDays' => 'min_age_days'] as $in => $key) {
            if (array_key_exists($in, $attrs)) {
                $s[$key] = max(0, (int) $attrs[$in]);
            }
        }
        if (array_key_exists('claimInstructions', $attrs)) {
            $s['claim_instructions'] = mb_substr(trim((string) $attrs['claimInstructions']), 0, 2000);
        }
        if (array_key_exists('claimLines', $attrs)) {
            $s['claim_lines'] = mb_substr(trim((string) $attrs['claimLines']), 0, 20000);
        }
        if (array_key_exists('skillQuestion', $attrs)) {
            $s['skill_question'] = mb_substr(trim((string) $attrs['skillQuestion']), 0, 300);
        }
        if (array_key_exists('skillAttempts', $attrs)) {
            // 0 = unlimited retries, no forfeit. Capped so a typo can't make a
            // giveaway effectively unclaimable.
            $s['skill_attempts'] = max(0, min(10, (int) $attrs['skillAttempts']));
        }
        if (array_key_exists('skillAnswer', $attrs)) {
            $s['skill_answer'] = mb_substr(trim((string) $attrs['skillAnswer']), 0, 120);
        }
        // A question with no answer could never be answered correctly, which
        // would lock everyone out of the giveaway — treat it as not set.
        if (($s['skill_question'] ?? '') !== '' && ($s['skill_answer'] ?? '') === '') {
            $errors['skillAnswer'] = $this->translator->trans('ernestdefoe-giveaways.api.skill_answer_required');
        }
        $g->settings = json_encode($s);
    }

    /**
     * The rules for an edit: draw terms fixed after the draw, no earlier end
     * by a host once people entered, and publishing a draft by hand.
     *
     * @param array<string, mixed> $attrs
     * @param array<string, string> $errors
     */
    private function checks(Giveaway $g, array $attrs, User $actor, ?array $before, ?Carbon $beforeEnds, array &$errors): void
    {
        $id = $g->exists ? $g->id : null;

        if ($id) {
            // Once drawn, the terms the winners were picked and judged under are
            // fixed. Changing the skill answer afterwards could fail the winner's
            // correct answer and move the prize on to someone else.
            if (! in_array($g->status, ['active', 'draft'], true) && $this->drawTerms($g) !== $before) {
                $errors['draw'] = $this->translator->trans('ernestdefoe-giveaways.api.locked_after_draw');
            }

            // A host may extend a giveaway people have entered, but not cut it
            // short: that is an early draw against a small pool by another route.
            if ($g->status === 'active' && $beforeEnds && $g->ends_at
                && $g->ends_at->copy()->startOfMinute()->lt($beforeEnds->copy()->startOfMinute())
                && ! $actor->hasPermission('giveaways.manage')
                && $g->entries()->exists()) {
                $errors['endsAt'] = $this->translator->trans('ernestdefoe-giveaways.api.ends_no_earlier');
            }
        }

        // Publishing a draft by hand. It has to end in the future, or it would
        // be drawn against nobody a minute later.
        if ($id && $g->isDraft() && ! empty($attrs['publish'])) {
            if ($g->ends_at && $g->ends_at->isPast()) {
                $errors['endsAt'] = $this->translator->trans('ernestdefoe-giveaways.api.ends_future');
            }
            $g->status = 'active';
        }
    }

    /** The settings a draw was made and judged under, normalised for comparison. */
    private function drawTerms(Giveaway $g): array
    {
        // Effective values, the same ones the edit form is filled from, so an
        // unchanged form saves cleanly.
        $s = $g->settingsArray();
        $skill = $g->requiresSkillAnswer();

        return [
            $skill ? trim((string) $s['skill_question']) : '',
            $skill ? trim((string) $s['skill_answer']) : '',
            $g->skillAttemptLimit(),
            (int) $g->winner_count,
            $g->ends_at ? $g->ends_at->copy()->startOfMinute()->getTimestamp() : null,
        ];
    }

    private function assertCanManage(User $actor, Giveaway $g): void
    {
        if (! $g->canBeManagedBy($actor)) {
            throw new \Flarum\User\Exception\PermissionDeniedException();
        }
    }

    private function date(mixed $value): ?Carbon
    {
        if ($value === null || $value === '') {
            return null;
        }

        try {
            return Carbon::parse((string) $value);
        } catch (InvalidFormatException $e) {
            // Unreadable: the caller turns this into a validation error.
            return null;
        }
    }

    private function url(mixed $v): ?string
    {
        $v = trim((string) $v);
        if ($v === '') {
            return null;
        }

        // The cover URL is interpolated into a CSS `url("...")` on the frontend,
        // so strip any character that could break out of the quoted value (quotes,
        // parens, backslash, whitespace/newlines) before it's ever stored.
        $v = str_replace(['"', "'", '(', ')', '\\', "\n", "\r", "\t", ' '], '', $v);

        $ok = filter_var($v, FILTER_VALIDATE_URL) || (str_starts_with($v, '/') && ! str_starts_with($v, '//'));

        return $ok ? mb_substr($v, 0, 600) : null;
    }
}
