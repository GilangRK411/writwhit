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

        // Filter berdasarkan kategori dan tag dihapus karena tidak digunakan lagi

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

    // ... (Method lainnya: update, delete)
}
