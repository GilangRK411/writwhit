<?php

namespace App\Http\Controllers\User;

use Illuminate\Http\Request;
use App\Http\Controllers\Controller;
use App\Models\Users\User;
use App\Models\Users\UserFollower; // Assuming you have this model

class UserController extends Controller
{
    public function getProfile() {
        $userId = auth()->id();
        $user = User::withCount('followers')->find($userId);

        if (!$user) {
            return response()->json(['error' => 'User not found'], 404);
        }

        // Prepare photo data if exists
        $photoData = null;
        if ($user->photo) {
            if (preg_match('/^data:(image\/\w+);base64,/', $user->photo, $type)) {
                $photoData = $user->photo; // Keep the full base64 string with mime type
            } else {
                // If it's raw base64 without mime type, we'll assume it's png
                $photoData = 'data:image/png;base64,' . $user->photo;
            }
        }

        return response()->json([
            'id' => $user->id,
            'name' => $user->name,
            'photo' => $photoData,
            'total_followers' => $user->followers_count
        ]);
    }

    public function getPhoto()
    {
        $user = auth()->user();

        if (!$user || !$user->photo) {
            return response()->json(['message' => 'Photo not found'], 404);
        }

        // Deteksi mime type dari base64
        if (preg_match('/^data:(image\/\w+);base64,/', $user->photo, $type)) {
            $imageData = substr($user->photo, strpos($user->photo, ',') + 1);
            $imageData = base64_decode($imageData);
            $mimeType = $type[1];

            return response($imageData, 200)->header('Content-Type', $mimeType);
        }

        // Jika tidak mengandung header mime, asumsi default image/png
        return response(base64_decode($user->photo), 200)
            ->header('Content-Type', 'image/png');
    }

    public function getTopAuthors(Request $request)
    {
        // You can customize the logic for 'top' authors, e.g., by followers count, articles count, etc.
        $limit = $request->input('limit', 10);
        $users = User::withCount('followers')
            ->orderByDesc('followers_count')
            ->take($limit)
            ->get();

        $authors = $users->map(function ($user) {
            // Prepare photo data if exists
            $photoData = null;
            if ($user->photo) {
                if (preg_match('/^data:(image\/\\w+);base64,/', $user->photo, $type)) {
                    $photoData = $user->photo;
                } else {
                    $photoData = 'data:image/png;base64,' . $user->photo;
                }
            }
            return [
                'id' => $user->id,
                'name' => $user->name,
                'photo' => $photoData,
                'total_followers' => $user->followers_count,
            ];
        });

        return response()->json($authors);
    }
}
