<?php

namespace App\Http\Controllers\Article\Write;

use App\Models\Articles\ArticleComment;
use App\Models\Articles\Article;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;
use App\Http\Controllers\Controller;
class ArticleCommentController extends Controller
{
    // Menambahkan komentar pada artikel
    public function store(Request $request, $articleId)
    {
        $validator = Validator::make($request->all(), [
            'content' => 'required|string|max:1000',
        ]);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 400);
        }

        $article = Article::findOrFail($articleId);

        // Menambahkan komentar ke artikel
        $comment = $article->comments()->create([
            'user_id' => auth()->id(),
            'content' => $request->content,
        ]);

        return response()->json([
            'message' => 'Comment added successfully!',
            'comment' => $comment
        ], 201);
    }

    // Mengambil semua komentar untuk artikel tertentu
    public function index($articleId)
    {
        $article = Article::findOrFail($articleId);

        // Mengambil komentar yang terkait dengan artikel
        $comments = $article->comments()->with('user')->get();

        return response()->json($comments);
    }

    // Menghapus komentar (opsional)
    public function destroy($articleId, $commentId)
    {
        $article = Article::findOrFail($articleId);
        $comment = $article->comments()->findOrFail($commentId);

        $this->authorize('delete', $comment);

        $comment->delete();

        return response()->json(['message' => 'Comment deleted successfully!']);
    }
}
