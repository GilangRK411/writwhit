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
            'blocks' => 'required|array',
            'blocks.*.type' => 'required|in:paragraph,image,quote,heading',
            'blocks.*.data' => 'required|array',
        ]);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 400);
        }

        DB::beginTransaction();
        try {
            $article = Article::create([
                'title' => $request->title,
                'user_id' => auth()->id(),
                'arcs_id' => $request->arcs_id, // pastikan frontend mengirim ini
                'published_at' => now(),
            ]);

            foreach ($request->blocks as $index => $block) {
                Paragraph::create([
                    'article_id' => $article->id,
                    'type' => $block['type'],
                    'data' => $block['data'],
                    'order' => $index,
                ]);
            }

            DB::commit();
            return response()->json([
                'message' => 'Article published!',
                'article' => $article->load('paragraphs')
            ], 201);

        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json(['error' => 'Publish failed: ' . $e->getMessage()], 500);
        }
    }

    // ... (Method lainnya: update, delete)
}
