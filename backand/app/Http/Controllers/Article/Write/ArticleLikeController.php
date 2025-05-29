<?php

namespace App\Http\Controllers\Article\Write;

use App\Models\Articles\ArticleLike;
use App\Models\Articles\Article;
use Illuminate\Http\Request;
use App\Http\Controllers\Controller;
class ArticleLikeController extends Controller
{
    // Menambahkan like pada artikel
    public function store($articleId)
    {
        $article = Article::findOrFail($articleId);

        // Cek apakah user sudah memberikan like pada artikel ini
        $existingLike = $article->likes()->where('user_id', auth()->id())->first();

        if ($existingLike) {
            return response()->json(['message' => 'You already liked this article.'], 400);
        }

        // Menambahkan like
        $article->likes()->create([
            'user_id' => auth()->id(),
        ]);

        return response()->json(['message' => 'Article liked successfully!']);
    }

    // Mengambil semua like untuk artikel
    public function index($articleId)
    {
        $article = Article::findOrFail($articleId);

        // Mengambil semua like yang terkait dengan artikel
        $likes = $article->likes()->with('user')->get();

        return response()->json($likes);
    }

    // Menghapus like (opsional)
    public function destroy($articleId)
    {
        $article = Article::findOrFail($articleId);
        $like = $article->likes()->where('user_id', auth()->id())->firstOrFail();

        $this->authorize('delete', $like);

        $like->delete();

        return response()->json(['message' => 'Like removed successfully!']);
    }

}

