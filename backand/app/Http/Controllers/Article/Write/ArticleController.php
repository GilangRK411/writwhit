<?php

namespace App\Http\Controllers\Article\Write;

use App\Models\Articles\Article;
use App\Models\Articles\ArticlePhoto;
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

    // Upload Foto ke Azure
    private function uploadToAzure($file, $articleId)
    {
        $fileName = 'articles/' . $articleId . '/' . uniqid() . '.' . $file->extension();
        $this->azureBlobClient->createBlockBlob(
            env('AZURE_STORAGE_CONTAINER'),
            $fileName,
            fopen($file->getRealPath(), 'r')
        );
        return $fileName;
    }

    // Publish Artikel
    public function store(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'title' => 'required|string|max:255',
            'content' => 'required|string',
            'photos' => 'nullable|array',
            'photos.*' => 'image|mimes:jpeg,png,jpg,gif|max:5120',
        ]);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 400);
        }

        DB::beginTransaction();
        try {
            $article = Article::create([
                'title' => $request->title,
                'content' => $request->content,
                'user_id' => auth()->id(),
                'published_at' => now(),
            ]);

            // Upload foto ke Azure
            if ($request->hasFile('photos')) {
                foreach ($request->file('photos') as $index => $photo) {
                    $path = $this->uploadToAzure($photo, $article->id);
                    ArticlePhoto::create([
                        'article_id' => $article->id,
                        'path' => $path,
                        'order' => $index,
                    ]);
                }
            }

            DB::commit();
            return response()->json([
                'message' => 'Article published!',
                'article' => $article->load('photos') // 'tags' tidak dimuat lagi
            ], 201);

        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json(['error' => 'Publish failed: ' . $e->getMessage()], 500);
        }
    }

    // ... (Method lainnya: update, delete)
}
