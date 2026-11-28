<?php

namespace ErnestDefoe\Giveaways\Contests;

use ErnestDefoe\Giveaways\DrawService;
use ErnestDefoe\Giveaways\Giveaway;
use ErnestDefoe\Rosette\Contest;
use ErnestDefoe\Rosette\Event\ContestFinalized;
use Flarum\Queue\AbstractJob;

/**
 * Pays every active giveaway linked to a finalized contest: a prize giveaway
 * goes to the members placed in the places it covers, a raffle is drawn among
 * the contest's entrants. Each giveaway is claimed by its own draw (only an
 * active one is paid), so a retried job pays nothing twice.
 */
class PayContestPrizes extends AbstractJob
{
    public function __construct(public int $contestId)
    {
    }

    public function handle(DrawService $draws): void
    {
        $contest = Contest::query()->find($this->contestId);
        if (! $contest instanceof Contest || $contest->final_at === null) {
            return;
        }
        // Rosette's own helpers, so places and entrants are read exactly as Rosette pays its prizes.
        $results = new ContestFinalized($contest);

        foreach (Giveaway::query()->where('contest_id', $contest->id)->where('status', 'active')->get() as $giveaway) {
            if ($giveaway->contest_mode === 'raffle') {
                $draws->drawAmong($giveaway, $results->entrants());
            } else {
                $draws->payPlaces($giveaway, $results->placed(), ContestLinks::places($giveaway->contest_places) ?? []);
            }
        }
    }
}
