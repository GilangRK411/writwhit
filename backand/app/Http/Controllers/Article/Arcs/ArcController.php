<?php

namespace App\Http\Controllers\Article\Arcs;

use App\Models\Arc\Arcs;
use App\Models\Books\Book;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;
use App\Http\Controllers\Controller;

class ArcController extends Controller
{

    public function index($bookId)
    {
        $book = Book::findOrFail($bookId);
        $arcs = Arcs::where('books_id', $bookId)
                    ->orderBy('order_number', 'asc')
                    ->get();

        return response()->json([
            'book' => $book,
            'arcs' => $arcs
        ]);
    }


    public function store(Request $request, $bookId)
    {
        $validator = Validator::make($request->all(), [
            'title' => 'required|string|max:255',
            'summary' => 'nullable|string',
            'order_number' => 'integer|min:1'
        ]);

        if ($validator->fails()) {
            return response()->json($validator->errors(), 422);
        }

        $arc = Arcs::create([
            'books_id' => $bookId,
            'title' => $request->title,
            'summary' => $request->summary,
            'order_number' => $request->order_number ?? 1,
        ]);

        return response()->json([
            'message' => 'Arc created successfully',
            'arc' => $arc
        ], 201);
    }


    public function show($arcId)
    {
        $arc = Arcs::findOrFail($arcId);
        return response()->json($arc);
    }


    public function update(Request $request, $arcId)
    {
        $arc = Arcs::findOrFail($arcId);

        $validator = Validator::make($request->all(), [
            'title' => 'sometimes|required|string|max:255',
            'summary' => 'nullable|string',
            'order_number' => 'sometimes|integer|min:1'
        ]);

        if ($validator->fails()) {
            return response()->json($validator->errors(), 422);
        }

        $arc->update($request->only(['title', 'summary', 'order_number']));

        return response()->json([
            'message' => 'Arc updated successfully',
            'arc' => $arc
        ]);
    }

    public function destroy($arcId)
    {
        $arc = Arcs::findOrFail($arcId);
        $arc->delete();

        return response()->json([
            'message' => 'Arc deleted successfully'
        ]);
    }

}
