<?php

namespace App\Http\Controllers\Article;

use App\Models\ArticleCategory;
use Illuminate\Http\Request;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;

class CategoryController extends Controller
{
    public function index(): JsonResponse
    {
        try {
            $categories = ArticleCategory::all();
            return response()->json([
                'success' => true,
                'data' => $categories
            ]);
        } catch (\Exception $e) {
            Log::error('Failed to fetch categories: ' . $e->getMessage());
            return response()->json([
                'success' => false,
                'message' => 'Failed to fetch categories'
            ], 500);
        }
    }

    public function store(Request $request): JsonResponse
    {
        try {
            // Support both single and bulk create
            if ($request->has('categories')) {
                return $this->bulkStore($request);
            }

            $request->validate([
                'name' => 'required|string|unique:article_categories,name',
            ]);

            $category = ArticleCategory::create($request->only('name'));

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
                'categories' => 'required|array',
                'categories.*.name' => 'required|string|unique:article_categories,name'
            ]);

            $createdCategories = [];
            foreach ($request->categories as $categoryData) {
                $createdCategories[] = ArticleCategory::create([
                    'name' => $categoryData['name']
                ]);
            }

            return response()->json([
                'success' => true,
                'data' => $createdCategories,
                'message' => 'Successfully created ' . count($createdCategories) . ' categories'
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
                'message' => 'Failed to create categories in bulk'
            ], 500);
        }
    }

    public function show(ArticleCategory $articleCategory): JsonResponse
    {
        try {
            $articleCategory->load('articles');
            return response()->json([
                'success' => true,
                'data' => $articleCategory
            ]);
        } catch (\Exception $e) {
            Log::error('Failed to fetch category: ' . $e->getMessage());
            return response()->json([
                'success' => false,
                'message' => 'Failed to fetch category'
            ], 500);
        }
    }

    public function update(Request $request, ArticleCategory $articleCategory): JsonResponse
    {
        try {
            $request->validate([
                'name' => 'required|string|unique:article_categories,name,' . $articleCategory->id,
            ]);

            $articleCategory->update($request->only('name'));

            return response()->json([
                'success' => true,
                'data' => $articleCategory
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

    public function destroy(ArticleCategory $articleCategory): JsonResponse
    {
        try {
            $articleCategory->delete();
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
}