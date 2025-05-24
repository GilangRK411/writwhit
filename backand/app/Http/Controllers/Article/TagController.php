<?php

namespace App\Http\Controllers\Article;

use App\Http\Controllers\Controller;
use App\Models\ArticleTag;
use Illuminate\Http\Request;

class TagController extends Controller
{
    // Menampilkan semua tag
    public function index()
    {
        return response()->json(ArticleTag::all());
    }

    // Menyimpan tag baru
    public function store(Request $request)
    {
        $request->validate([
            'name' => 'required|unique:article_tags|max:255',
        ]);

        $tag = ArticleTag::create($request->only('name'));

        return response()->json($tag, 201);
    }

    // Mengambil tag tertentu
    public function show(ArticleTag $tag)
    {
        return response()->json($tag);
    }

    // Menghapus tag
    public function destroy(ArticleTag $tag)
    {
        $tag->delete();

        return response()->json(['message' => 'Tag deleted successfully']);
    }
}

