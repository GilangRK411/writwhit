<?php

namespace App\Http\Controllers\Article;

use App\Http\Controllers\Controller;
use App\Models\Tag;
use Illuminate\Http\Request;

class TagController extends Controller
{
    // Menampilkan semua tag
    public function index()
    {
        return response()->json(Tag::all());
    }

    // Menyimpan tag baru
    public function store(Request $request)
    {
        $request->validate([
            'name' => 'required|unique:tags|max:255',
        ]);

        $tag = Tag::create($request->only('name'));

        return response()->json($tag, 201);
    }

    // Mengambil tag tertentu
    public function show(Tag $tag)
    {
        return response()->json($tag);
    }

    // Menghapus tag
    public function destroy(Tag $tag)
    {
        $tag->delete();

        return response()->json(['message' => 'Tag deleted successfully']);
    }
}

