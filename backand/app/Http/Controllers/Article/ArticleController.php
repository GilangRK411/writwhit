<?php

namespace App\Http\Controllers\Article;

use App\Models\Article;
use App\Models\Tag;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;
use App\Http\Controllers\Controller;

class ArticleController extends Controller
{
    // Create Artikel
    public function store(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'title' => 'required|string|max:255',
            'content' => 'required|string',
            'photo' => 'nullable|string',
            'tags' => 'nullable|array',
            'tags.*' => 'exists:tags,id',
            'category_id' => 'required|exists:categories,id',
        ]);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 400);
        }

        $article = Article::create([
            'title' => $request->title,
            'content' => $request->content,
            'photo' => $request->photo,
            'user_id' => auth()->id(),
            'category_id' => $request->category_id,
        ]);

        if ($request->tags) {
            $article->tags()->sync($request->tags);
        }

        return response()->json([
            'message' => 'Article created successfully!',
            'article' => $article->load('tags', 'category')
        ], 201);
    }

    public function index()
    {
        $articles = Article::with('tags', 'comments', 'likes')->get();
        return response()->json($articles);
    }

    public function update(Request $request, $id)
    {
        $article = Article::findOrFail($id);

        $this->authorize('update', $article);

        $validator = Validator::make($request->all(), [
            'title' => 'required|string|max:255',
            'content' => 'required|string',
            'photo' => 'nullable|string',
            'tags' => 'nullable|array',
            'tags.*' => 'exists:tags,id',
            'category_id' => 'required|exists:categories,id',
        ]);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 400);
        }

        $article->update([
            'title' => $request->title,
            'content' => $request->content,
            'photo' => $request->photo,
            'category_id' => $request->category_id,
        ]);

        if ($request->tags) {
            $article->tags()->sync($request->tags);
        }

        return response()->json([
            'message' => 'Article updated successfully!',
            'article' => $article->load('tags', 'category')
        ]);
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

