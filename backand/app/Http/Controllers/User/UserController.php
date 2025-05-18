<?php

namespace App\Http\Controllers\User;

use Illuminate\Http\Request;
use App\Http\Controllers\Controller;
use App\Models\User;

class UserController extends Controller
{
    public function getProfile() {
        $userId = auth()->id();
        $user = User::find($userId);
        if (!$user) {
            return response()->json(['error' => 'User not found'], 404);
        }
        // Only return id, name, and email
        return response()->json([
            'id' => $user->id,
            'name' => $user->name,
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
}
