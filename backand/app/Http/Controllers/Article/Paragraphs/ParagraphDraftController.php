<?php

namespace App\Http\Controllers\Article\Paragraphs;

use App\Http\Controllers\Controller;
use App\Models\Paragraphs\Paragraph;
use App\Models\Paragraphs\ParagraphDraft;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use App\Models\Paragraphs\ParagraphVersionHistory;
use Illuminate\Support\Carbon;
use App\Services\AzureStorageService;

class ParagraphDraftController extends Controller
{
    public function index(Request $request)
    {
        $query = ParagraphDraft::with('paragraph')
            ->where('user_id', auth()->id());

        if ($request->has('article_id')) {
            $query->whereHas('paragraph', fn ($q) => $q->where('article_id', $request->article_id));
        }

        return response()->json([
            'drafts' => $query->orderByDesc('created_at')->get(),
        ]);
    }

    public function autosave(Request $request)
    {
        $request->validate([
            'temp_id' => 'required|string',
            'data' => 'required|array',
            'type' => 'required|in:paragraph,image,audio,quote,heading',
            'order' => 'required|integer',
            'article_id' => 'nullable|integer',
        ]);

        DB::beginTransaction();
        try {
            $paragraphId = null;
            if ($request->filled('article_id')) {
                // Cek apakah sudah ada paragraph dengan temp_id
                $latest = ParagraphDraft::where('temp_id', $request->temp_id)
                    ->orderByDesc('created_at')->first();

                // Jika belum ada paragraph_id, buat baru
                if ($latest && $latest->paragraph_id) {
                    $paragraphId = $latest->paragraph_id;
                } else {
                    $paragraph = Paragraph::create([
                        'article_id' => $request->article_id,
                        'data' => $request->data,
                        'type' => $request->type,
                        'order' => $request->order,
                    ]);
                    $paragraphId = $paragraph->id;
                }
            }

            $data = $request->data;
            if ($request->type === 'image' && isset($data['file'])) {
                $azure = new AzureStorageService();
                // Check if there's an existing draft with an image to delete old file
                $existingDraft = ParagraphDraft::where('temp_id', $request->temp_id)
                    ->where('user_id', auth()->id())
                    ->first();
                if ($existingDraft && isset($existingDraft->data['url']) && !empty($existingDraft->data['url'])) {
                    try {
                        // Extract the file path from the URL for deletion
                        $oldFilePath = str_replace(env('AZURE_STORAGE_URL') . '/' . env('AZURE_STORAGE_CONTAINER') . '/', '', $existingDraft->data['url']);
                        $azure->delete($oldFilePath);
                    } catch (\Exception $e) {
                        // Log the error but continue with the upload process
                        \Log::warning('Failed to delete old paragraph image: ' . $e->getMessage(), ['path' => $existingDraft->data['url']]);
                    }
                }
                // Upload the new file
                $filePath = $azure->upload($data['file'], 'paragraph-photos');
                $data['url'] = $filePath;
            }

            // Check if draft exists for the temp_id and user_id
            $draft = ParagraphDraft::where('temp_id', $request->temp_id)
                ->where('user_id', auth()->id())
                ->first();

            if ($draft) {
                // Update existing draft
                $draft->update([
                    'data' => $data,
                    'type' => $request->type,
                    'order' => $request->order,
                    'is_autosave' => true,
                    'is_current' => true,
                ]);
            } else {
                // Create new draft if it doesn't exist
                $draft = ParagraphDraft::create([
                    'temp_id' => $request->temp_id,
                    'paragraph_id' => $paragraphId,
                    'user_id' => auth()->id(),
                    'data' => $data,
                    'type' => $request->type,
                    'order' => $request->order,
                    'is_autosave' => true,
                    'is_current' => true,
                ]);
            }

            DB::commit();
            return response()->json([
                'message' => 'Draft autosaved.',
                'draft' => $draft,
            ]);
        } catch (\Throwable $e) {
            DB::rollBack();
            return response()->json(['error' => 'Autosave failed: ' . $e->getMessage()], 500);
        }
    }

    public function history(Request $request)
    {
        $request->validate(['temp_id' => 'required|string']);

        $drafts = ParagraphDraft::where('temp_id', $request->temp_id)
            ->where('user_id', auth()->id())
            ->orderByDesc('created_at')
            ->get();

        return response()->json([
            'history' => $drafts,
        ]);
    }

    public function destroy(Request $request, $temp_id)
    {
        DB::beginTransaction();
        try {
            // Find all drafts with the given temp_id for the authenticated user
            $drafts = ParagraphDraft::where('temp_id', $temp_id)
                ->where('user_id', auth()->id())
                ->get();

            // If no drafts found, return 404
            if ($drafts->isEmpty()) {
                return response()->json(['error' => 'No drafts found.'], 404);
            }

            // Handle file deletion if the draft contains an image
            foreach ($drafts as $draft) {
                if ($draft->type === 'image' && isset($draft->data['url'])) {
                    try {
                        $azure = new AzureStorageService();
                        $filePath = str_replace(env('AZURE_STORAGE_URL') . '/' . env('AZURE_STORAGE_CONTAINER') . '/', '', $draft->data['url']);
                        $azure->delete($filePath);
                    } catch (\Exception $e) {
                        \Log::warning('Failed to delete paragraph image: ' . $e->getMessage(), ['path' => $draft->data['url']]);
                        // Continue with deletion even if file deletion fails
                    }
                }
            }

            // Delete all drafts
            ParagraphDraft::where('temp_id', $temp_id)
                ->where('user_id', auth()->id())
                ->delete();

            DB::commit();
            return response()->json(['message' => 'Drafts deleted successfully.']);
        } catch (\Throwable $e) {
            DB::rollBack();
            return response()->json(['error' => 'Delete failed: ' . $e->getMessage()], 500);
        }
    }
}
