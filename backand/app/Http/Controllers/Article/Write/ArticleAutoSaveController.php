<?php

namespace App\Http\Controllers\Article\Write;

use App\Models\Articles\ArticleAutosave;
use App\Models\Articles\Article;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;
use App\Http\Controllers\Controller;
use App\Services\AzureStorageService;

class ArticleAutoSaveController extends Controller
{
    private $azureStorageService;

    public function __construct()
    {
        $this->azureStorageService = new AzureStorageService();
    }

    // Auto-save Draft
    public function store(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'title' => 'required|string|max:255',
            'article_id' => [
                'nullable',
                function ($attribute, $value, $fail) {
                    if ($value !== null && !Article::where('id', $value)->exists()) {
                        $fail('The selected article id is invalid.');
                    }
                },
            ],
            'content' => 'nullable|string', // JSON string berisi content blocks
            'cover_photo' => 'nullable|image|mimes:jpeg,png,jpg,gif,webp|max:5120',
        ]);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 400);
        }

        try {
            $attributes = [
                'user_id' => auth()->id(),
                'article_id' => $request->article_id,
            ];
            $values = [
                'title' => $request->title,
                'content' => $request->content,
                'last_updated_at' => now(),
            ];

            // Handle cover photo upload
            if ($request->hasFile('cover_photo')) {
                // Check if there's an existing autosave to delete old cover photo
                $existingAutosave = ArticleAutosave::where($attributes)->first();
                if ($existingAutosave && $existingAutosave->cover_photo) {
                    try {
                        $this->azureStorageService->delete($existingAutosave->cover_photo);
                    } catch (\Exception $e) {
                        // Log the error but continue with the upload process
                        \Log::warning('Failed to delete old cover photo: ' . $e->getMessage(), ['path' => $existingAutosave->cover_photo]);
                    }
                }

                $coverPhotoPath = $this->azureStorageService->upload($request->file('cover_photo'), 'chapter-photos');
                $values['cover_photo'] = $coverPhotoPath;
            }

            // Extract arcs_id from request input or content
            $inputData = $request->all();
            $arcsId = null;
            if (isset($inputData['arcs_id'])) {
                $arcsId = $inputData['arcs_id'];
            } elseif (array_key_exists('arcs_id', $inputData)) {
                $arcsId = $inputData['arcs_id'];
            } elseif (!empty($request->content)) {
                $content = json_decode($request->content, true);
                if (isset($content['arcs_id'])) {
                    $arcsId = $content['arcs_id'];
                }
            }
            if ($arcsId !== null) {
                $values['arcs_id'] = $arcsId;
            }

            $autosave = ArticleAutosave::updateOrCreate($attributes, $values);

            return response()->json([
                'message' => 'Draft saved!',
                'draft' => $autosave
            ]);

        } catch (\Exception $e) {
            return response()->json(['error' => 'Auto-save failed: ' . $e->getMessage()], 500);
        }
    }

    // Get Draft by User
    public function index()
    {
        $drafts = ArticleAutosave::where('user_id', auth()->id())
            ->latest('last_updated_at')
            ->get();

        return response()->json($drafts);
    }

    // Hapus Draft
    public function destroy($id)
    {
        $draft = ArticleAutosave::where('user_id', auth()->id())
            ->findOrFail($id);

        // Delete cover photo if exists
        if ($draft->cover_photo) {
            $this->azureStorageService->delete($draft->cover_photo);
        }

        $draft->delete();
        return response()->json(['message' => 'Draft deleted!']);
    }
}
