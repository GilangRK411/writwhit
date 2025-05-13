<?php

namespace App\Policies;

use App\Models\User;
use App\Models\Like;

class LikePolicy
{
    public function delete(User $user, Like $like): bool
    {
        return $user->id === $like->user_id;
    }
}

