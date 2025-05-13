<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\LoginRegister\RegisterController;
use App\Http\Controllers\LoginRegister\LoginController;
use App\Http\Controllers\LoginRegister\LogoutController;
use App\Http\Controllers\LoginRegister\MeController;
use App\Http\Controllers\Token\RefreshToken;
use App\Http\Controllers\User\DashboardController;
use App\Http\Controllers\Article\CommentController;
use App\Http\Controllers\Article\LikeController;
use App\Http\Controllers\Article\ArticleController;

// Public Authentication Routes
Route::post('register', [RegisterController::class, 'register']);
Route::post('login', [LoginController::class, 'login']);
Route::get('me', [MeController::class, 'me']);

// Refresh Token
Route::post('/refresh-token', [RefreshToken::class, 'refreshToken']);

// Protected Routes
Route::middleware(['auth:api', 'check.token.validity'])->group(function () {


    // Logout
    Route::post('logout', [LogoutController::class, 'logout']);

    // Articles
    Route::resource('articles', ArticleController::class);

    // Dashboard
    Route::put('dashboard', [DashboardController::class, 'update']);

    // Comments
    Route::prefix('articles/{articleId}/comments')->group(function () {
        Route::post('/', [CommentController::class, 'store']);
        Route::get('/', [CommentController::class, 'index']);
        Route::delete('{commentId}', [CommentController::class, 'destroy']);
    });

    // Likes
    Route::prefix('articles/{articleId}/likes')->group(function () {
        Route::post('/', [LikeController::class, 'store']);
        Route::get('/', [LikeController::class, 'index']);
        Route::delete('/', [LikeController::class, 'destroy']);
    });
});

