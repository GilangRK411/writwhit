<?php

namespace App\Http\Controllers\Article\Paragraps;

use App\Models\Paragraphs\Paragraph;
use App\Http\Controllers\Controller;
use Illuminate\Http\Request;

class ParagraphController extends Controller
{
    public function update(Request $request, Paragraph $paragraph)
    {
        $request->validate([
            'data' => 'required|array',
        ]);

        $paragraph->update([
            'data' => $request->data
        ]);

        return response()->json(['message' => 'Paragraph updated.']);
    }

    public function destroy(Paragraph $paragraph)
    {
        $paragraph->delete();
        return response()->json(['message' => 'Paragraph deleted.']);
    }

    public function store(Request $request)
    {
        $request->validate([
            'article_id' => 'required|exists:articles,id',
            'type' => 'required|in:paragraph,image,quote,heading',
            'data' => 'required|array',
            'order' => 'required|integer',
        ]);

        $paragraph = Paragraph::create($request->only(['article_id', 'type', 'data', 'order']));

        return response()->json([
            'message' => 'Paragraph created.',
            'paragraph' => $paragraph
        ]);
    }

    // Untuk nested comments nanti
    public function comments(Paragraph $paragraph)
    {
        return response()->json([
            'comments' => $paragraph->comments // relasi harus dibuat di model
        ]);
    }
}
