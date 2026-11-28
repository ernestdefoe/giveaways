<?php

namespace ErnestDefoe\Giveaways\Contests;

use Flarum\Foundation\AbstractServiceProvider;

/** While Rosette is enabled, giveaways can be its contests' prizes. */
class RosetteProvider extends AbstractServiceProvider
{
    public function register(): void
    {
        $this->container->bind(ContestLinks::class, RosetteLinks::class);
    }
}
