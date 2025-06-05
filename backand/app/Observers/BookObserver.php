<?php

namespace App\Observers;

use App\Models\Books\Book;

class BookObserver
{
    public function created(Book $book): void
    {
        $book->user->increment('book_count');
    }

    public function deleted(Book $book): void
    {
        $book->user->decrement('book_count');
    }
}
