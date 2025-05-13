<?php

namespace App\Http\Controllers\User;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;
use App\Http\Controllers\Controller;
use App\Models\Article;

class DashboardController extends Controller
{
    // Menampilkan Dashboard dan Info User
    public function index(Request $request)
    {
        $user = auth()->user();

        // Mengambil data artikel dan statistik
        $articles = Article::with('comments', 'likes')->where('user_id', $user->id)->get();
        $articleCount = $articles->count();
        $commentCount = $articles->flatMap->comments->count();
        $likeCount = $articles->flatMap->likes->count();

        return response()->json([
            'user' => [
                'name' => $user->name,
                'email' => $user->email,
                'username' => $user->username,
                'birthdate' => $user->birthdate,
                'photo' => $user->photo,
                'article_count' => $articleCount,
                'comment_count' => $commentCount,
                'like_count' => $likeCount,
            ],
            'articles' => $articles,
        ]);
    }

    // Fungsi untuk update data user
    public function update(Request $request)
    {
        $user = auth()->user();

        // Validasi input
        $validator = Validator::make($request->all(), [
            'name' => 'required|string|max:255',
            'username' => 'nullable|string|max:255|unique:users,username,' . $user->id,
            'birthdate' => 'nullable|date',
            'photo' => 'nullable|string',  // Base64 string
        ]);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 400);
        }

        // Update data user
        $user->update([
            'name' => $request->name,
            'username' => $request->username,
            'birthdate' => $request->birthdate,
            'photo' => $request->photo,  // Menyimpan foto base64
        ]);

        return response()->json([
            'message' => 'Profile updated successfully!',
            'user' => $user,
        ]);
    }
}

