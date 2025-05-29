<?php

namespace App\Policies\Article;

use App\Models\Users\User;
use App\Models\Articles\ArticleLike;

class ArticleLikePolicy
{
    public function delete(User $user, ArticleLike $like): bool
    {
        return $user->id === $like->user_id;
    }
}

