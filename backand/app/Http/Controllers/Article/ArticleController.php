<?php

namespace App\Http\Controllers\Article;

use App\Models\Article;
use App\Models\ArticlePhoto;
use App\Models\Tag;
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
            'tags.*' => 'exists:tags,id',
            'category_id' => 'required|exists:categories,id',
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
                'category_id' => $request->category_id,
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

    // ... (Method lainnya: update, delete, index)
}