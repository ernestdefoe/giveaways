<?php

use Illuminate\Database\Schema\Blueprint;
use Illuminate\Database\Schema\Builder;

/**
 * A giveaway can be a Rosette contest's prize: `contest_id` (no foreign key,
 * Rosette is optional), `contest_mode` ("prize" pays the places in
 * `contest_places`, "raffle" draws among the entrants), both set only while
 * Rosette is enabled.
 */
return [
    'up' => function (Builder $schema) {
        $schema->table('giveaways', function (Blueprint $table) {
            $table->unsignedInteger('contest_id')->nullable()->index();
            $table->string('contest_mode', 8)->nullable();
            $table->string('contest_places', 60)->nullable();
        });
    },
    'down' => function (Builder $schema) {
        $schema->table('giveaways', function (Blueprint $table) {
            $table->dropIndex(['contest_id']);
            $table->dropColumn(['contest_id', 'contest_mode', 'contest_places']);
        });
    },
];
