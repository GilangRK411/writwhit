<?php

namespace App\Http\Controllers\Article\Paragraphs;

use App\Models\Paragraphs\Paragraph;
use App\Models\Paragraphs\ParagraphVersionHistory;
use Illuminate\Http\Request;
use App\Http\Controllers\Controller;

class ParagraphVersionHistoryController extends Controller
{
    // GET /api/paragraphs/{paragraph}/versions or /api/paragraphs/temp/{temp_id}/versions
    public function index(Request $request, Paragraph $paragraph = null)
    {
        if ($paragraph) {
            $versions = $paragraph->versions()->orderByDesc('version_number')->get();
        } else {
            $tempId = $request->route('temp_id');
            $versions = ParagraphVersionHistory::where('temp_id', $tempId)
                ->where('user_id', auth()->id())
                ->orderByDesc('version_number')
                ->get();
        }

        return response()->json($versions);
    }

    // GET /api/paragraphs/{paragraph}/versions/{version} or /api/paragraphs/temp/{temp_id}/versions/{version}
    public function show(Request $request, Paragraph $paragraph = null, $version)
    {
        if ($paragraph) {
            $version = $paragraph->versions()->where('version_number', $version)->firstOrFail();
        } else {
            $tempId = $request->route('temp_id');
            $version = ParagraphVersionHistory::where('temp_id', $tempId)
                ->where('user_id', auth()->id())
                ->where('version_number', $version)
                ->firstOrFail();
        }

        return response()->json($version);
    }

    // POST /api/paragraphs/{paragraph}/versions or /api/paragraphs/temp/{temp_id}/versions
    public function store(Request $request, Paragraph $paragraph = null)
    {
        $tempId = $request->route('temp_id') ?? $request->input('temp_id');
        $paragraphId = $paragraph ? $paragraph->id : null;

        $lastVersion = ParagraphVersionHistory::where(function ($query) use ($paragraphId, $tempId) {
            if ($paragraphId) {
                $query->where('paragraph_id', $paragraphId);
            } else {
                $query->where('temp_id', $tempId);
            }
        })->max('version_number') ?? 0;

        $version = ParagraphVersionHistory::create([
            'paragraph_id'   => $paragraphId,
            'temp_id'        => $tempId,
            'user_id'        => auth()->id(),
            'version_number' => $lastVersion + 1,
            'data'           => $paragraph ? $paragraph->data : $request->input('data'),
            'type'           => $paragraph ? $paragraph->type : $request->input('type'),
            'order'          => $paragraph ? $paragraph->order : $request->input('order'),
            'source'         => $request->input('source', 'manual'), // bisa autosave/manual/publish
        ]);

        return response()->json($version, 201);
    }

    // POST /api/paragraphs/{paragraph}/versions/{version}/restore or /api/paragraphs/temp/{temp_id}/versions/{version}/restore
    public function restore(Request $request, Paragraph $paragraph = null, $version)
    {
        if ($paragraph) {
            $history = $paragraph->versions()->where('version_number', $version)->firstOrFail();

            // Optional: Backup current version
            $currentVersion = $paragraph->versions()->max('version_number') ?? 0;
            ParagraphVersionHistory::create([
                'paragraph_id'   => $paragraph->id,
                'user_id'        => auth()->id(),
                'version_number' => $currentVersion + 1,
                'data'           => $paragraph->data,
                'type'           => $paragraph->type,
                'order'          => $paragraph->order,
                'source'         => 'restore',
            ]);

            // Restore data
            $paragraph->update([
                'data'  => $history->data,
                'type'  => $history->type,
                'order' => $history->order,
            ]);

            return response()->json($paragraph->fresh());
        } else {
            $tempId = $request->route('temp_id');
            $history = ParagraphVersionHistory::where('temp_id', $tempId)
                ->where('user_id', auth()->id())
                ->where('version_number', $version)
                ->firstOrFail();

            // For unpublished paragraphs, restoration might need to be handled differently
            // Perhaps update the draft or return the data to be applied manually
            return response()->json([
                'message' => 'History data retrieved for unpublished paragraph. Apply manually to draft if needed.',
                'history' => $history,
            ]);
        }
    }
}
