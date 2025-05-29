<?php

namespace App\Listeners;

use App\Events\TagViewed;

class TagClickCount
{
    public function handle(TagViewed $event)
    {
        $event->tag->increment('click_count');
    }
}
