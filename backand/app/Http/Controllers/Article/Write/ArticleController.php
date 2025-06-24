<?php

namespace App\Http\Controllers\Article\Write;

use App\Models\Articles\Article;
use App\Models\Paragraphs\Paragraph;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;
use App\Http\Controllers\Controller;
use Illuminate\Support\Facades\DB;
use MicrosoftAzure\Storage\Blob\BlobRestProxy;
use App\Services\AzureStorageService;

class ArticleController extends Controller
{
    private $azureBlobClient;
    private $azureStorageService;

    public function __construct()
    {
        $this->azureBlobClient = BlobRestProxy::createBlobService(
            env('AZURE_STORAGE_CONNECTION_STRING')
        );
        $this->azureStorageService = new AzureStorageService();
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
            'cover_photo' => 'nullable|image|mimes:jpeg,png,jpg,gif,webp|max:5120',
        ]);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 400);
        }

        try {
            $coverPhotoPath = null;
            if ($request->hasFile('cover_photo')) {
                $coverPhotoPath = $this->azureStorageService->upload($request->file('cover_photo'), 'chapter-photos');
            }

            $article = Article::create([
                'title' => $request->title,
                'arcs_id' => $request->arcs_id,
                'cover_photo' => $coverPhotoPath,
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
            'cover_photo' => 'nullable|image|mimes:jpeg,png,jpg,gif,webp|max:5120',
        ]);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 400);
        }

        try {
            $article = Article::findOrFail($id);

            $updateData = [
                'title' => $request->title,
                'arcs_id' => $request->arcs_id,
            ];

            // Handle cover photo update
            if ($request->hasFile('cover_photo')) {
                // Delete old cover photo if exists
                if ($article->cover_photo) {
                    $this->azureStorageService->delete($article->cover_photo);
                }

                // Upload new cover photo
                $updateData['cover_photo'] = $this->azureStorageService->upload($request->file('cover_photo'), 'chapter-photos');
            }

            $article->update($updateData);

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
            DB::beginTransaction();

            $article = Article::findOrFail($id);

            // Delete associated paragraphs first to maintain referential integrity
            Paragraph::where('article_id', $article->id)->delete();

            // Delete cover photo from Azure storage if exists
            if ($article->cover_photo) {
                $this->azureStorageService->delete($article->cover_photo);
            }

            $article->delete();

            DB::commit();

            return response()->json([
                'message' => 'Article and its associated content deleted successfully!'
            ]);

        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json([
                'error' => 'Failed to delete article: ' . $e->getMessage()
            ], 500);
        }
    }
}
