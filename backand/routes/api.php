<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\CommentController;
use App\Http\Controllers\LikeController;
use App\Http\Controllers\ArticleController;

// Authentication Routes
Route::post('/register', [AuthController::class, 'register']);
Route::post('/login', [AuthController::class, 'login']);
Route::middleware('auth:api')->post('/logout', [AuthController::class, 'logout']);

// Article Routes
Route::middleware('auth:api')->resource('articles', ArticleController::class);

// Protected Routes
Route::middleware('auth:api')->group(function () {

    // Dashboard
    Route::put('/dashboard', [DashboardController::class, 'update']);

    // Comments
    Route::prefix('/articles/{articleId}/comments')->group(function () {
        Route::post('/', [CommentController::class, 'store']);
        Route::get('/', [CommentController::class, 'index']);
        Route::delete('/{commentId}', [CommentController::class, 'destroy']);
    });

    // Likes
    Route::prefix('/articles/{articleId}/likes')->group(function () {
        Route::post('/', [LikeController::class, 'store']);
        Route::get('/', [LikeController::class, 'index']);
        Route::delete('/', [LikeController::class, 'destroy']);
    });
});
