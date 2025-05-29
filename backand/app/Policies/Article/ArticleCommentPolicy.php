<?php

namespace App\Policies\Article;

use App\Models\Users\User;
use App\Models\Articles\ArticleComment;

class ArticleCommentPolicy
{
    public function delete(User $user, ArticleComment $comment): bool
    {
        return $user->id === $comment->user_id;
    }
}

