<?php

namespace App\Http\Controllers\Article\Books;

use App\Http\Controllers\Controller;
use App\Events\TagViewed;
use App\Models\Books\BookTags;
use Illuminate\Http\Request;

class BookTagController extends Controller
{
    // Menampilkan semua tag
    public function index()
    {
        return response()->json([
            'data' => BookTags::select('id', 'name', 'click_count')
                ->orderBy('click_count', 'desc')
                ->get()
        ]);
    }

    // Menyimpan tag baru
    public function store(Request $request)
    {
        $request->validate([
            'name' => 'required|unique:book_tags|max:255',
        ]);

        $tag = BookTags::create($request->only('name'));

        return response()->json($tag, 201);
    }

    // Mengambil tag tertentu (dan menambah click count)
    public function show(BookTags $book_tag)
    {
        // Dispatch event (akan memicu listener)
        event(new TagViewed($book_tag));

        return response()->json([
            'id' => $book_tag->id,
            'name' => $book_tag->name,
            'click_count' => $book_tag->click_count
        ]);
    }

    // Menghapus tag
    public function destroy(BookTags $tag)
    {
        $tag->delete();
        return response()->json(['message' => 'Tag deleted successfully']);
    }

    public function incrementClick($id)
    {
        try {
            $tag = BookTags::find($id);

            if (!$tag) {
                return response()->json([
                    'error' => 'Tag not found',
                    'database_records' => BookTags::all()->pluck('id') // Cek semua ID yang ada
                ], 404);
            }

            $tag->increment('click_count');
            return response()->json($tag);

        } catch (\Exception $e) {
            return response()->json([
                'error' => $e->getMessage(),
                'trace' => $e->getTrace() // Hanya untuk development!
            ], 500);
        }
    }

    // Search tags by query
    public function search(Request $request)
    {
        $query = $request->get('query', '');

        if (empty($query)) {
            return response()->json([
                'data' => []
            ]);
        }

        $tags = BookTags::where('name', 'like', "%{$query}%")
            ->select('id', 'name', 'click_count')
            ->orderBy('click_count', 'desc')
            ->limit(10)
            ->get();

        return response()->json([
            'data' => $tags
        ]);
    }
}
