<?php

namespace App\Http\Controllers\Article\Books;

use App\Models\Books\BookComment;
use App\Models\Books\Book;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;
use App\Http\Controllers\Controller;
class BookCommentController extends Controller
{
    public function store(Request $request, $bookId)
    {
        $validator = Validator::make($request->all(), [
            'content' => 'required|string|max:1000',
        ]);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 400);
        }

        $book = Book::findOrFail($bookId);

        // Menambahkan komentar ke artikel
        $comment = $book->comments()->create([
            'user_id' => auth()->id(),
            'content' => $request->content,
        ]);

        return response()->json([
            'message' => 'Comment added successfully!',
            'comment' => $comment
        ], 201);
    }

    // Mengambil semua komentar untuk artikel tertentu
    public function index($bookId)
    {
        $book = Book::findOrFail($bookId);

        // Mengambil komentar yang terkait dengan artikel
        $comments = $book->comments()->with('user')->get();

        return response()->json($comments);
    }

    // Menghapus komentar (opsional)
    public function destroy($bookId, $commentId)
    {
        $book = Book::findOrFail($bookId);
        $comment = $book->comments()->findOrFail($commentId);

        $this->authorize('delete', $comment);

        $comment->delete();

        return response()->json(['message' => 'Comment deleted successfully!']);
    }
}
