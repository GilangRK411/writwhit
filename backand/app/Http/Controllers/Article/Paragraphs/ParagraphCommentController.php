<?php

namespace App\Http\Controllers\Article\Paragraphs;

use App\Http\Controllers\Controller;
use App\Models\Paragraphs\ParagraphComment;
use App\Models\Paragraphs\Paragraph;
use Illuminate\Http\Request;
class ParagraphCommentController extends Controller
{

    public function index(Paragraph $paragraph)
    {
        $comments = $paragraph->comments()->with(['user', 'replies.user'])->latest()->get();

        return response()->json([
            'comments' => $comments
        ]);
    }

    public function store(Request $request, Paragraph $paragraph)
    {
        $validated = $request->validate([
            'content' => 'required|string',
            'parent_id' => 'nullable|exists:paragraph_comments,id'
        ]);

        $comment = ParagraphComment::create([
            'paragraph_id' => $paragraph->id,
            'user_id' => auth()->id(),
            'content' => $validated['content'],
            'parent_id' => $validated['parent_id'] ?? null
        ]);

        return response()->json([
            'message' => 'Comment added.',
            'comment' => $comment->load('user')
        ], 201);
    }

    public function destroy(ParagraphComment $comment)
    {
        if ($comment->user_id !== auth()->id()) {
            return response()->json(['error' => 'Unauthorized'], 403);
        }

        $comment->delete();

        return response()->json(['message' => 'Comment deleted.']);
    }
}
