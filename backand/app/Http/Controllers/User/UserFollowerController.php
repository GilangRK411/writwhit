<?php

namespace App\Http\Controllers\User;

use App\Http\Controllers\Controller;
use App\Models\Users\UserFollower;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class UserFollowerController extends Controller
{
    // Follow a user
    public function follow($userId)
    {
        $followerId = Auth::id();

        // Prevent user from following themselves
        if ($followerId == $userId) {
            return response()->json(['message' => 'You cannot follow yourself'], 400);
        }

        // Check if already following
        $alreadyFollowing = UserFollower::where('user_id', $userId)
            ->where('follower_id', $followerId)
            ->exists();

        if ($alreadyFollowing) {
            return response()->json(['message' => 'You are already following this user'], 409);
        }

        // Create the follow relationship
        UserFollower::create([
            'user_id' => $userId,
            'follower_id' => $followerId,
        ]);

        return response()->json(['message' => 'Successfully followed the user']);
    }

    // Unfollow a user
    public function unfollow($userId)
    {
        $followerId = Auth::id();

        $follow = UserFollower::where('user_id', $userId)
            ->where('follower_id', $followerId)
            ->first();

        if (!$follow) {
            return response()->json(['message' => 'You are not following this user'], 404);
        }

        $follow->delete();

        return response()->json(['message' => 'Successfully unfollowed the user']);
    }
}
