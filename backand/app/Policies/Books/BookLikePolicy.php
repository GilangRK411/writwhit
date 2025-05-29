<?php

namespace App\Policies\Books;

use App\Models\Users\User;
use App\Models\Books\BookLike;

class BookLikePolicy
{
    public function delete(User $user, BookLike $like): bool
    {
        return $user->id === $like->user_id;
    }
}

