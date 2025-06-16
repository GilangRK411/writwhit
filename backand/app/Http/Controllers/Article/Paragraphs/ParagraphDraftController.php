<?php

namespace App\Http\Controllers\Article\Paragraphs;

use App\Models\Paragraphs\Paragraph;
use App\Models\Paragraphs\ParagraphDraft;
use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

class ParagraphDraftController extends Controller
{
    // GET /paragraphs/{paragraph}/drafts
    public function index(Paragraph $paragraph)
    {
        $drafts = ParagraphDraft::where('paragraph_id', $paragraph->id)
            ->orderBy('created_at', 'desc')
            ->get();

        return response()->json([
            'drafts' => $drafts
        ]);
    }

    public function store(Request $request, Paragraph $paragraph)
    {
        $request->validate([
            'data' => 'required|array', // Tetap validasi sebagai array
            'type' => 'required|in:paragraph,image,audio,quote,heading',
            'order' => 'required|integer',
            'is_autosave' => 'boolean'
        ]);

        DB::beginTransaction();
        try {
            // Set semua draft sebelumnya menjadi tidak current
            ParagraphDraft::where('paragraph_id', $paragraph->id)
                ->where('is_current', true)
                ->update(['is_current' => false]);

            // Buat draft baru - Eloquent akan otomatis konversi array ke JSON
            $draft = ParagraphDraft::create([
                'paragraph_id' => $paragraph->id,
                'user_id' => auth()->id(),
                'data' => $request->data, // Eloquent casting akan handle konversi
                'type' => $request->type,
                'order' => $request->order,
                'is_current' => true,
                'is_autosave' => $request->is_autosave ?? true
            ]);

            DB::commit();

            return response()->json([
                'message' => 'Draft saved successfully',
                'draft' => $draft
            ], 201);

        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json([
                'error' => 'Failed to save draft: ' . $e->getMessage()
            ], 500);
        }
    }

    // POST /paragraphs/save-draft (untuk artikel baru tanpa paragraph ID)
    public function storeDraftWithoutParagraph(Request $request)
    {
        $request->validate([
            'article_id' => 'nullable|exists:articles,id',
            'data' => 'required|array',
            'type' => 'required|in:paragraph,image,audio,quote,heading',
            'order' => 'required|integer',
            'is_autosave' => 'boolean',
            'temp_id' => 'required|string' // ID sementara untuk tracking
        ]);

        DB::beginTransaction();
        try {
            // Jika ada article_id, buat paragraph dulu
            if ($request->article_id) {
                $paragraph = Paragraph::create([
                    'article_id' => $request->article_id,
                    'type' => $request->type,
                    'data' => $request->data, // Eloquent casting akan handle konversi
                    'order' => $request->order
                ]);

                // Kemudian buat draft
                $draft = ParagraphDraft::create([
                    'paragraph_id' => $paragraph->id,
                    'user_id' => auth()->id(),
                    'data' => $request->data, // Eloquent casting akan handle konversi
                    'type' => $request->type,
                    'order' => $request->order,
                    'is_current' => true,
                    'is_autosave' => $request->is_autosave ?? true
                ]);

                DB::commit();

                return response()->json([
                    'message' => 'Draft saved successfully',
                    'draft' => $draft,
                    'paragraph' => $paragraph,
                    'temp_id' => $request->temp_id
                ], 201);
            } else {
                // Jika belum ada article_id, simpan sebagai temporary draft
                // Kita akan menggunakan sistem yang berbeda untuk ini
                return response()->json([
                    'message' => 'Article must be created first before saving paragraph drafts',
                    'temp_id' => $request->temp_id
                ], 400);
            }

        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json([
                'error' => 'Failed to save draft: ' . $e->getMessage()
            ], 500);
        }
    }

    public function restore(Paragraph $paragraph, ParagraphDraft $draft)
    {
        if ($draft->paragraph_id !== $paragraph->id) {
            return response()->json([
                'error' => 'Draft does not belong to this paragraph'
            ], 400);
        }

        // Update the paragraph with draft data
        $draft->paragraph->update([
            'data' => $draft->data, // Data sudah dalam format JSON string dari database
            'type' => $draft->type,
            'order' => $draft->order
        ]);

        return response()->json([
            'message' => 'Draft restored successfully.',
            'paragraph' => $draft->paragraph
        ]);
    }

    // PATCH /paragraphs/drafts/{draft} - Update draft yang sudah ada
    public function updateDraft(Request $request, ParagraphDraft $draft)
    {
        $request->validate([
            'data' => 'required|array',
            'type' => 'required|in:paragraph,image,audio,quote,heading',
            'order' => 'required|integer',
            'is_autosave' => 'boolean'
        ]);

        // Pastikan draft milik user yang sedang login
        if ($draft->user_id !== auth()->id()) {
            return response()->json([
                'error' => 'Unauthorized to update this draft'
            ], 403);
        }

        try {
            $draft->update([
                'data' => $request->data,
                'type' => $request->type,
                'order' => $request->order,
                'is_autosave' => $request->is_autosave ?? true,
                'updated_at' => now()
            ]);

            return response()->json([
                'message' => 'Draft updated successfully',
                'draft' => $draft
            ], 200);

        } catch (\Exception $e) {
            return response()->json([
                'error' => 'Failed to update draft: ' . $e->getMessage()
            ], 500);
        }
    }

    // GET /paragraphs/drafts/{draft} - Get single draft
    public function showDraft(ParagraphDraft $draft)
    {
        // Pastikan draft milik user yang sedang login atau draft bisa diakses publik
        if ($draft->user_id !== auth()->id()) {
            return response()->json([
                'error' => 'Unauthorized to access this draft'
            ], 403);
        }

        return response()->json([
            'draft' => $draft
        ]);
    }
}
