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
    public function store(Request $request, Book $bookId)
    {
        $request->validate([
            'rating' => 'required|integer|between:1,5'
        ]);

        if (!Auth::check()) {
            return response()->json(['error' => 'Unauthorized'], 401);
        }

        BookRating::updateOrCreate(
            ['book_id' => $bookId->id, 'user_id' => Auth::id()],
            ['rating' => $request->rating]
        );

        // Hitung ulang average rating
        $avg = BookRating::where('book_id', $bookId->id)->avg('rating');

        return response()->json([
            'success' => true,
            'newAverageRating' => $avg,
            'userRating' => $request->rating
        ], 200);
    }

    // Update rating
    public function update(Request $request, Book $bookId, BookRating $rating)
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
    public function destroy(Book $bookId, BookRating $rating)
    {
        $this->authorize('delete', $rating);

        $rating->delete();

        return redirect()->back()->with('success', 'Rating berhasil dihapus!');
    }

    // Mendapatkan rating user untuk buku tertentu
    public function getUserRatings(Request $request)
    {
        if (!Auth::check()) {
            return response()->json([]);
        }

        $bookIds = $request->input('book_ids');

        if (!is_array($bookIds) || empty($bookIds)) {
            return response()->json(['error' => 'Invalid book_ids parameter'], 400);
        }

        $ratings = BookRating::whereIn('book_id', $bookIds)
            ->where('user_id', Auth::id())
            ->pluck('rating', 'book_id');

        return response()->json($ratings);
    }

    public function index(Book $bookId)
    {
        $avg = BookRating::where('book_id', $bookId->id)->avg('rating');
        $count = BookRating::where('book_id', $bookId->id)->count();

        $userRating = null;
        if (Auth::check()) {
            $userRating = BookRating::where('book_id', $bookId->id)
                ->where('user_id', Auth::id())
                ->value('rating');
        }

        $distribution = [];
        for ($i = 5; $i >= 1; $i--) {
            $distribution[] = BookRating::where('book_id', $bookId->id)->where('rating', $i)->count();
        }

        return response()->json([
            'rating' => $userRating,
            'average' => $avg,
            'count' => $count,
            'distribution' => $distribution
        ]);
    }
}