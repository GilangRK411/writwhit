<?php

namespace App\Http\Controllers\Article\Books;

use Illuminate\Http\Request;
use App\Models\Books\BookRating;
use App\Models\Books\Book;
use App\Http\Controllers\Controller;
use Illuminate\Support\Facades\Auth;

class BookRatingController extends Controller
{
    // Submit rating dari user
    public function store(Request $request, Book $book)
    {
        $request->validate([
            'rating' => 'required|integer|between:1,5'
        ]);

        // Cek apakah user sudah login
        if (!Auth::check()) {
            return redirect()->back()->with('error', 'Anda harus login untuk memberikan rating.');
        }

        // Update atau create rating
        BookRating::updateOrCreate(
            [
                'book_id' => $book->id,
                'user_id' => Auth::id()
            ],
            [
                'rating' => $request->rating
            ]
        );

        return redirect()->back()->with('success', 'Rating berhasil disimpan!');
    }

    // Update rating
    public function update(Request $request, Book $book, BookRating $rating)
    {
        $this->authorize('update', $rating);

        $request->validate([
            'rating' => 'required|integer|between:1,5'
        ]);

        $rating->update([
            'rating' => $request->rating
        ]);

        return redirect()->back()->with('success', 'Rating berhasil diperbarui!');
    }

    // Hapus rating
    public function destroy(Book $book, BookRating $rating)
    {
        $this->authorize('delete', $rating);

        $rating->delete();

        return redirect()->back()->with('success', 'Rating berhasil dihapus!');
    }

    // Mendapatkan rating user untuk buku tertentu
    public function getUserRating(Book $book)
    {
        if (!Auth::check()) {
            return response()->json(['rating' => null]);
        }

        $rating = BookRating::where('book_id', $book->id)
            ->where('user_id', Auth::id())
            ->first();

        return response()->json([
            'rating' => $rating ? $rating->rating : null
        ]);
    }
}