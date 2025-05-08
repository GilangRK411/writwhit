<?php

namespace App\Http\Controllers;

use App\Models\Article;
use App\Models\Tag;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

class ArticleController extends Controller
{
    // Create Artikel
    public function store(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'title' => 'required|string|max:255',
            'content' => 'required|string',
            'photo' => 'nullable|string',  // Base64
            'tags' => 'nullable|array',
        ]);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 400);
        }

        $article = Article::create([
            'title' => $request->title,
            'content' => $request->content,
            'photo' => $request->photo,  // Foto dalam format base64
            'user_id' => auth()->id(),
        ]);

        // Menambahkan tag jika ada
        if ($request->tags) {
            $tags = Tag::whereIn('id', $request->tags)->get();
            $article->tags()->attach($tags);
        }

        return response()->json(['message' => 'Article created successfully!', 'article' => $article], 201);
    }

    // Read Artikel
    public function index()
    {
        $articles = Article::with('tags', 'comments', 'likes')->get();
        return response()->json($articles);
    }

    // Update Artikel
    public function update(Request $request, $id)
    {
        $article = Article::findOrFail($id);

        $this->authorize('update', $article);  // Pastikan hanya pemilik artikel yang bisa mengedit

        $article->update([
            'title' => $request->title,
            'content' => $request->content,
            'photo' => $request->photo,
        ]);

        return response()->json(['message' => 'Article updated successfully!', 'article' => $article]);
    }

    // Delete Artikel
    public function destroy($id)
    {
        $article = Article::findOrFail($id);

        $this->authorize('delete', $article);  // Pastikan hanya pemilik artikel yang bisa menghapus

        $article->delete();

        return response()->json(['message' => 'Article deleted successfully!']);
    }
}

