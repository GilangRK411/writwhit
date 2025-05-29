<?php

namespace App\Policies\Books;

use App\Models\Users\User;
use App\Models\Books\BookComment;

class BookCommentPolicy
{
    public function delete(User $user, BookComment $comment): bool
    {
        return $user->id === $comment->user_id;
    }
}

