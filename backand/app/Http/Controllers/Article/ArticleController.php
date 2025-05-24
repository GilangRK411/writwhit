<?php

namespace App\Http\Controllers\Article;

use App\Models\Article;
use App\Models\ArticlePhoto;
use App\Models\ArticleTag;
use App\Models\ArticleCategory;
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
        $query = Article::with(['tags', 'photos', 'user', 'categories'])
            ->orderBy('published_at', 'desc');

        // Add filters if needed
        if ($request->has('category_id')) {
            $query->whereHas('categories', function($q) use ($request) {
                $q->where('article_categories.id', $request->category_id);
            });
        }

        if ($request->has('tag_id')) {
            $query->whereHas('tags', function($q) use ($request) {
                $q->where('article_tags.id', $request->tag_id);
            });
        }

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
            'tags' => 'nullable|array',
            'tags.*' => 'integer|exists:article_tags,id',
            'categories' => 'required|array',          // Wajib array
            'categories.*' => 'integer|exists:article_categories,id',  // Setiap item harus ID kategori yang valid
        ]);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 400);
        }

        DB::beginTransaction();
        try {

            // Find or create categories by ID
            $categories = $request->categories; // Sudah array of ID

            // Create article with categories
            $article = Article::create([
                'title' => $request->title,
                'content' => $request->content,
                'user_id' => auth()->id(),
                'published_at' => now(),
            ]);

            $article->categories()->sync($categories);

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

            // Sync tags
            if ($request->tags) {
                $article->tags()->sync($request->tags);
            }

            DB::commit();
            return response()->json([
                'message' => 'Article published!',
                'article' => $article->load('tags', 'photos')
            ], 201);

        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json(['error' => 'Publish failed: ' . $e->getMessage()], 500);
        }
    }

    // ... (Method lainnya: update, delete)
}