<?php

namespace App\Events;

use App\Models\Books\BookTags;
use Illuminate\Foundation\Events\Dispatchable;

class TagViewed
{
    use Dispatchable;

    public $tag;

    public function __construct(BookTags $tag)
    {
        $this->tag = $tag;
    }
}
