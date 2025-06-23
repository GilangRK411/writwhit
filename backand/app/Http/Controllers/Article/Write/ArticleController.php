<?php

namespace App\Http\Controllers\Article\Write;

use App\Models\Articles\Article;
use App\Models\Paragraphs\Paragraph;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;
use App\Http\Controllers\Controller;
use Illuminate\Support\Facades\DB;
use MicrosoftAzure\Storage\Blob\BlobRestProxy;

class ArticleController extends Controller
{
    private $azureBlobClient;

    public function __construct()
    {
        $this->azureBlobClient = BlobRestProxy::createBlobService(
            env('AZURE_STORAGE_CONNECTION_STRING')
        );
    }

    // Get list of articles
    public function index(Request $request)
    {
        $query = Article::with(['photos', 'user']) // Hapus 'tags', 'categories'
            ->orderBy('published_at', 'desc');

        $articles = $query->paginate(10);

        return response()->json([
            'articles' => $articles
        ]);
    }


    public function store(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'title' => 'required|string|max:255',
            'arcs_id' => 'required|exists:arcs,id',
        ]);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 400);
        }

        try {
            $article = Article::create([
                'title' => $request->title,
                'arcs_id' => $request->arcs_id,
                'published_at' => now(),
            ]);

            return response()->json([
                'message' => 'Article created successfully!',
                'article' => $article,
                'id' => $article->id
            ], 201);

        } catch (\Exception $e) {
            return response()->json(['error' => 'Failed to create article: ' . $e->getMessage()], 500);
        }
    }

    public function show($id)
    {
        try {
            $article = Article::findOrFail($id);
            return response()->json([
                'article' => $article
            ]);
        } catch (\Exception $e) {
            return response()->json(['error' => 'Article not found'], 404);
        }
    }

    public function update(Request $request, $id)
    {
        $validator = Validator::make($request->all(), [
            'title' => 'required|string|max:255',
            'arcs_id' => 'required|exists:arcs,id',
        ]);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 400);
        }

        try {
            $article = Article::findOrFail($id);

            $article->update([
                'title' => $request->title,
                'arcs_id' => $request->arcs_id,
            ]);

            return response()->json([
                'message' => 'Article updated successfully!',
                'article' => $article
            ]);

        } catch (\Exception $e) {
            return response()->json(['error' => 'Failed to update article: ' . $e->getMessage()], 500);
        }
    }
    public function destroy($id)
    {
        try {
            $article = Article::findOrFail($id);
            $article->delete();

            return response()->json(['message' => 'Article deleted successfully!']);
        } catch (\Exception $e) {
            return response()->json(['error' => 'Failed to delete article: ' . $e->getMessage()], 500);
        }
    }
}
