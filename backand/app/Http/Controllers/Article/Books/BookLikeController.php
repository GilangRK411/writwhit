<?php

namespace App\Http\Controllers\Article\Books;

use App\Models\Books\BookLike;
use App\Models\Books\Book;
use Illuminate\Http\Request;
use App\Http\Controllers\Controller;
class BookLikeController extends Controller
{
    // Menambahkan like pada artikel
    public function store($bookId)
    {
        $book = Book::findOrFail($bookId);

        // Cek apakah user sudah memberikan like pada artikel ini
        $existingLike = $book->likes()->where('user_id', auth()->id())->first();

        if ($existingLike) {
            return response()->json(['message' => 'You already liked this Book.'], 400);
        }

        // Menambahkan like
        $book->likes()->create([
            'user_id' => auth()->id(),
        ]);

        return response()->json(['message' => 'Book liked successfully!']);
    }

    // Mengambil semua like untuk artikel
    public function index($bookId)
    {
        $book = Book::findOrFail($bookId);

        // Mengambil semua like yang terkait dengan artikel
        $likes = $book->likes()->with('user')->get();

        return response()->json($likes);
    }

    // Menghapus like (opsional)
    public function destroy($bookId)
    {
        $book = Book::findOrFail($bookId);
        $like = $book->likes()->where('user_id', auth()->id())->firstOrFail();

        $this->authorize('delete', $like);

        $like->delete();

        return response()->json(['message' => 'Like removed successfully!']);
    }

}

