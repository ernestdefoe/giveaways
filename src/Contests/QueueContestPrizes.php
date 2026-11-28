<?php

namespace ErnestDefoe\Giveaways\Contests;

use ErnestDefoe\Giveaways\Giveaway;
use ErnestDefoe\Rosette\Event\ContestFinalized;
use Illuminate\Contracts\Queue\Queue;

/**
 * A contest's places are final: queue paying the giveaways linked to it. The
 * event can fire inside a member's page view, so the work goes to the queue.
 */
class QueueContestPrizes
{
    public function __construct(private readonly Queue $queue)
    {
    }

    public function handle(ContestFinalized $event): void
    {
        $contestId = (int) $event->contest->id;
        if (Giveaway::query()->where('contest_id', $contestId)->where('status', 'active')->exists()) {
            $this->queue->push(new PayContestPrizes($contestId));
        }
    }
}
