<?php

namespace App\Http\Controllers\Profile;

use Illuminate\Http\Request;
use App\Http\Controllers\Controller;
use App\Models\Users\UserReadingList;
use App\Models\Users\User;
use App\Services\AzureStorageService;

class UserProfileController extends Controller
{
    public function show(Request $request, $userId)
    {
        $user = is_numeric($userId)
            ? User::find($userId)
            : User::where('username', $userId)->first();

        if (!$user) {
            return response()->json([
                'message' => 'User not found'
            ], 404);
        }

        // Return the profile data
        return response()->json([
            'data' => [
                'id' => $user->id,
                'name' => $user->name,
                'username' => $user->username,
                'photo' => $user->photo,
                'book_count' => $user->book_count,
                'location' => $user->location,
                'social_media' => $user->social_media,
                'personal_website' => $user->personal_website,
                'about' => $user->about,
                'created_at' => $user->created_at,
            ]
        ]);
    }

    public function update(Request $request, $userId)
    {
        $user = is_numeric($userId)
            ? User::find($userId)
            : User::where('username', $userId)->first();

        if (!$user) {
            return response()->json([
                'message' => 'User not found'
            ], 404);
        }

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'username' => 'required|string|max:255|unique:users,username,'.$user->id,
            'photo' => 'sometimes|file|image|max:2048',
            'location' => 'nullable|string|max:255',
            'social_media' => 'nullable|string|max:255',
            'personal_website' => 'nullable|string|max:255',
            'about' => 'nullable|string',
        ]);

        try {
            if ($request->hasFile('photo')) {
                $azure = new AzureStorageService();
                $photoPath = $azure->upload($request->file('photo'), 'user-photos');

                // Hapus foto lama jika ada
                if ($user->photo) {
                    $azure->delete($user->photo);
                }

                $validated['photo'] = $photoPath;
            }

            $user->update($validated);

            // Refresh model untuk mendapatkan data terbaru dari database
            $user->refresh();

            return response()->json([
                'message' => 'Profile updated successfully',
                'data' => $user->only([
                    'id', 'name', 'username', 'photo', 'book_count',
                    'location', 'social_media', 'personal_website', 'about'
                ])
            ]);

        } catch (\Exception $e) {
            return response()->json([
                'message' => 'Failed to update profile',
                'error' => $e->getMessage()
            ], 500);
        }
    }

}
