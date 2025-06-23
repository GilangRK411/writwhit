<?php

namespace App\Http\Controllers\Article\Paragraphs;

use App\Models\Paragraphs\Paragraph;
use App\Models\Paragraphs\ParagraphDraft;
use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use App\Services\AzureStorageService;

class ParagraphController extends Controller
{
    public function update(Request $request, Paragraph $paragraph)
    {
        $request->validate([
            'data' => 'required|array',
            'type' => 'required|in:paragraph,image,audio,quote,heading',
            'order' => 'required|integer'
        ]);

        $data = $request->data;
        if ($request->type === 'image' && isset($data['file'])) {
            $azure = new AzureStorageService();
            $filePath = $azure->upload($data['file'], 'paragraph-photos');
            $data['url'] = env('AZURE_STORAGE_URL') . '/' . env('AZURE_STORAGE_CONTAINER') . '/' . $filePath;
        }

        $paragraph->update([
            'data' => $data, // Eloquent casting akan handle konversi
            'type' => $request->type,
            'order' => $request->order
        ]);

        return response()->json([
            'message' => 'Paragraph updated.',
            'paragraph' => $paragraph
        ]);
    }

    public function destroy(Paragraph $paragraph)
    {
        // Hapus semua draft terkait
        ParagraphDraft::where('paragraph_id', $paragraph->id)->delete();

        // Hapus paragraf utama
        $paragraph->delete();

        return response()->json(['message' => 'Paragraph and its drafts deleted.']);
    }

    public function store(Request $request)
    {
        $request->validate([
            'article_id' => 'required|exists:articles,id',
            'type' => 'required|in:paragraph,image,audio,quote,heading',
            'data' => 'required|array',
            'order' => 'required|integer',
        ]);

        $data = $request->data;
        if ($request->type === 'image' && isset($data['file'])) {
            $azure = new AzureStorageService();
            $filePath = $azure->upload($data['file'], 'paragraph-photos');
            $data['url'] = env('AZURE_STORAGE_URL') . '/' . env('AZURE_STORAGE_CONTAINER') . '/' . $filePath;
        }

        $paragraph = Paragraph::create([
            'article_id' => $request->article_id,
            'type' => $request->type,
            'data' => $data, // Eloquent casting akan handle konversi
            'order' => $request->order
        ]);

        return response()->json([
            'message' => 'Paragraph created.',
            'paragraph' => $paragraph
        ]);
    }

    public function bulkStore(Request $request)
    {
        $request->validate([
            'paragraphs' => 'required|array',
            'paragraphs.*.article_id' => 'required|exists:articles,id',
            'paragraphs.*.type' => 'required|in:paragraph,image,audio,quote,heading',
            'paragraphs.*.data' => 'required|array',
            'paragraphs.*.order' => 'required|integer',
        ]);

        DB::beginTransaction();
        try {
            $createdParagraphs = [];

            foreach ($request->paragraphs as $paragraphData) {
                $data = $paragraphData['data'];
                if ($paragraphData['type'] === 'image' && isset($data['file'])) {
                    $azure = new AzureStorageService();
                    $filePath = $azure->upload($data['file'], 'paragraph-photos');
                    $data['url'] = env('AZURE_STORAGE_URL') . '/' . env('AZURE_STORAGE_CONTAINER') . '/' . $filePath;
                }

                $paragraph = Paragraph::create([
                    'article_id' => $paragraphData['article_id'],
                    'type' => $paragraphData['type'],
                    'data' => $data, // Eloquent casting akan handle konversi
                    'order' => $paragraphData['order']
                ]);
                $createdParagraphs[] = $paragraph;
            }

            DB::commit();

            return response()->json([
                'message' => 'Paragraphs created successfully.',
                'paragraphs' => $createdParagraphs,
                'ids' => collect($createdParagraphs)->pluck('id')->toArray()
            ], 201);

        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json([
                'error' => 'Failed to create paragraphs in bulk: ' . $e->getMessage()
            ], 500);
        }
    }

    public function history(Paragraph $paragraph)
    {
        $drafts = ParagraphDraft::where('paragraph_id', $paragraph->id)
            ->where('user_id', auth()->id())
            ->orderBy('created_at', 'desc')
            ->get();

        return response()->json([
            'drafts' => $drafts
        ]);
    }
}
