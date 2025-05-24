<?php

namespace App\Policies;

use App\Models\User;
use App\Models\ArticleLike;

class LikePolicy
{
    public function delete(User $user, ArticleLike $like): bool
    {
        return $user->id === $like->user_id;
    }
}

