<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\LoginRegister\LoginController;
use App\Http\Controllers\LoginRegister\LogoutController;
use App\Http\Controllers\LoginRegister\MeController;
use App\Http\Controllers\LoginRegister\RegisterController;
use App\Http\Controllers\Token\RefreshToken;
use App\Http\Controllers\User\DashboardController;
use App\Http\Controllers\Article\ArticleController;
use App\Http\Controllers\Article\CategoryController;
use App\Http\Controllers\Article\CommentController;
use App\Http\Controllers\Article\LikeController;
use App\Http\Controllers\Article\TagController;

// Public Authentication Routes
Route::post('register', [RegisterController::class, 'register']);
Route::post('login', [LoginController::class, 'login']);
Route::get('me', [MeController::class, 'me']);

// Token Refresh
Route::post('refresh', [RefreshToken::class, 'refreshToken']);

// Protected Routes
Route::middleware(['auth:api', 'check.token.validity'])->group(function () {

    // Authentication
    Route::post('logout', [LogoutController::class, 'logout']);

    // User Dashboard
    Route::put('dashboard', [DashboardController::class, 'update']);

    // Article Routes
    Route::prefix('articles')->group(function () {
        Route::get('/', [ArticleController::class, 'index']);
        Route::post('/', [ArticleController::class, 'store']);
        Route::put('{id}', [ArticleController::class, 'update']);
        Route::delete('{id}', [ArticleController::class, 'destroy']);

        // Comments
        Route::prefix('{articleId}/comments')->group(function () {
            Route::post('/', [CommentController::class, 'store']);
            Route::get('/', [CommentController::class, 'index']);
            Route::delete('{commentId}', [CommentController::class, 'destroy']);
        });

        // Likes
        Route::prefix('{articleId}/likes')->group(function () {
            Route::post('/', [LikeController::class, 'store']);
            Route::get('/', [LikeController::class, 'index']);
            Route::delete('/', [LikeController::class, 'destroy']);
        });
    });

    // Category Routes
    Route::prefix('categories')->group(function () {
        Route::get('/', [CategoryController::class, 'index']);
        Route::post('/', [CategoryController::class, 'store']);
        Route::get('{id}', [CategoryController::class, 'show']);
        Route::put('{id}', [CategoryController::class, 'update']);
        Route::delete('{id}', [CategoryController::class, 'destroy']);
    });

    // Tag Routes
    Route::prefix('tags')->group(function () {
        Route::get('/', [TagController::class, 'index']);
        Route::post('/', [TagController::class, 'store']);
        Route::get('{tag}', [TagController::class, 'show']);
        Route::delete('{tag}', [TagController::class, 'destroy']);
    });

});

