<?php

namespace App\Providers;

use Illuminate\Auth\Events\Registered;
use Illuminate\Auth\Listeners\SendEmailVerificationNotification;
use Illuminate\Foundation\Support\Providers\EventServiceProvider as ServiceProvider;
use Illuminate\Support\Facades\Event;
use App\Events\BookRead;
use App\Listeners\UpdateBookTotalRead;
use App\Events\TagViewed;
use App\Listeners\TagClickCount;

class EventServiceProvider extends ServiceProvider
{
    protected $listen = [
        BookRead::class => [
            UpdateBookTotalRead::class,
        ],
        TagViewed::class => [
            TagClickCount::class,
        ],
    ];
}
