<?php

namespace App\Http\Controllers\Article\Books;

use App\Models\Books\BookCategory;
use Illuminate\Http\Request;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;

class BookCategoryController extends Controller
{
    public function index(): JsonResponse
    {
        try {
            $category = BookCategory::all();
            return response()->json([
                'success' => true,
                'data' => $category
            ]);
        } catch (\Exception $e) {
            Log::error('Failed to fetch category: ' . $e->getMessage());
            return response()->json([
                'success' => false,
                'message' => 'Failed to fetch category'
            ], 500);
        }
    }

    public function store(Request $request): JsonResponse
    {
        try {
            // Support both single and bulk create
            if ($request->has('category')) {
                return $this->bulkStore($request);
            }

            $request->validate([
                'name' => 'required|string|unique:book_categories,name',
            ]);

            $category = BookCategory::create($request->only('name'));

            return response()->json([
                'success' => true,
                'data' => $category
            ], 201);
        } catch (ValidationException $e) {
            return response()->json([
                'success' => false,
                'errors' => $e->errors()
            ], 422);
        } catch (\Exception $e) {
            Log::error('Failed to create category: ' . $e->getMessage());
            return response()->json([
                'success' => false,
                'message' => 'Failed to create category'
            ], 500);
        }
    }

    protected function bulkStore(Request $request): JsonResponse
    {
        try {
            $request->validate([
                'category' => 'required|array',
                'category.*.name' => 'required|string|unique:book_categories,name'
            ]);

            $createdCategory = [];
            foreach ($request->category as $categoryData) {
                $createdCategory[] = BookCategory::create([
                    'name' => $categoryData['name']
                ]);
            }

            return response()->json([
                'success' => true,
                'data' => $createdCategory,
                'message' => 'Successfully created ' . count($createdCategory) . ' category'
            ], 201);
        } catch (ValidationException $e) {
            return response()->json([
                'success' => false,
                'errors' => $e->errors()
            ], 422);
        } catch (\Exception $e) {
            Log::error('Bulk category creation failed: ' . $e->getMessage());
            return response()->json([
                'success' => false,
                'message' => 'Failed to create category in bulk'
            ], 500);
        }
    }

    public function show($id): JsonResponse
    {
        try {
            $book_category = BookCategory::findOrFail($id);

            // Load books with their photos
            $book_category->load(['book' => function($query) {
                $query->select('books.id', 'books.title')
                      ->with(['photos' => function($query) {
                          $query->select('id', 'book_id', 'path');
                      }]);
            }]);

            return response()->json([
                'success' => true,
                'data' => $book_category
            ]);
        } catch (\Exception $e) {
            Log::error('Failed to fetch category: ' . $e->getMessage());
            return response()->json([
                'success' => false,
                'message' => 'Failed to fetch category'
            ], 500);
        }
    }

    public function update(Request $request, BookCategory $bookCategory): JsonResponse
    {
        try {
            $request->validate([
                'name' => 'required|string|unique:book_categories,name,' . $bookCategory->id,
            ]);

            $bookCategory->update($request->only('name'));

            return response()->json([
                'success' => true,
                'data' => $bookCategory
            ]);
        } catch (ValidationException $e) {
            return response()->json([
                'success' => false,
                'errors' => $e->errors()
            ], 422);
        } catch (\Exception $e) {
            Log::error('Failed to update category: ' . $e->getMessage());
            return response()->json([
                'success' => false,
                'message' => 'Failed to update category'
            ], 500);
        }
    }

    public function destroy(BookCategory $bookCategory): JsonResponse
    {
        try {
            $bookCategory->delete();
            return response()->json([
                'success' => true,
                'message' => 'Category deleted successfully'
            ]);
        } catch (\Exception $e) {
            Log::error('Failed to delete category: ' . $e->getMessage());
            return response()->json([
                'success' => false,
                'message' => 'Failed to delete category'
            ], 500);
        }
    }

    public function popular()
    {
        $categories = BookCategory::orderBy('book_use_count', 'desc')->take(10)->get();
        return response()->json([
            'success' => true,
            'data' => $categories
        ]);
    }
}