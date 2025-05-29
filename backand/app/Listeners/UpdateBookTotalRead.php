<?php

namespace App\Listeners;

use App\Events\BookRead;

class UpdateBookTotalRead
{
    public function handle(BookRead $event): void
    {
        $event->book->increment('total_read');
    }
}

