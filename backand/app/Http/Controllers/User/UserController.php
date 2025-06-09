<?php

namespace App\Http\Controllers\User;

use Illuminate\Http\Request;
use App\Http\Controllers\Controller;
use App\Models\Users\User;
use App\Models\Users\UserFollower; // Assuming you have this model
use Illuminate\Support\Facades\Auth;

class UserController extends Controller
{
    public function getProfile() {
        $userId = auth()->id();
        $user = User::withCount('followers')
            ->with('categoryPreferences')
            ->find($userId);

        if (!$user) {
            return response()->json(['error' => 'User not found'], 404);
        }

        return response()->json([
            'id' => $user->id,
            'username' => $user->username,
            'photo' => $user->photo,
            'total_followers' => $user->followers_count,
            'category_preferences' => $user->categoryPreferences,
        ]);
    }

    public function getPhoto()
    {
        $user = auth()->user();

        if (!$user || !$user->photo) {
            return response()->json(['message' => 'Photo not found'], 404);
        }

        $azureUrl = 'https://medriumstorage.blob.core.windows.net/article-photos/' . $user->photo;
        return redirect($azureUrl);
    }

    public function getTopAuthors(Request $request)
    {
        // You can customize the logic for 'top' authors, e.g., by followers count, articles count, etc.
        $limit = $request->input('limit', 10);
        $userId = Auth::id();
        $authors = User::withCount('followers')
            ->orderByDesc('followers_count')
            ->take($limit)
            ->get();

        // Tambahkan is_followed untuk setiap author
        $authors->transform(function ($author) use ($userId) {
            $author->is_followed = $author->followers()->where('follower_id', $userId)->exists();
            return $author;
        });

        $authors = $authors->map(function ($user) {
            return [
                'id' => $user->id,
                'username' => $user->username,
                'photo' => $user->photo, // hanya path
                'total_followers' => $user->followers_count,
                'is_followed' => $user->is_followed,
            ];
        });

        return response()->json($authors);
    }
}
