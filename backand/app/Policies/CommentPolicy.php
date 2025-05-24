<?php

namespace App\Policies;

use App\Models\User;
use App\Models\ArticleComment;

class CommentPolicy
{
    public function delete(User $user, ArticleComment $comment): bool
    {
        return $user->id === $comment->user_id;
    }
}

