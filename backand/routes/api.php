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
use App\Http\Controllers\Token\CsrfTokenController;
use Illuminate\Session\Middleware\StartSession;
use App\Http\Controllers\User\UserController;

// Public Authentication Routes
Route::post('register', [RegisterController::class, 'register']);
Route::post('login', [LoginController::class, 'login']);

// CSRF Token Endpoint
Route::middleware([StartSession::class])->get('csrf-token', [CsrfTokenController::class, 'getToken']);

// Token Refresh
Route::middleware([StartSession::class, 'csrf.token'])->post('refresh', [RefreshToken::class, 'refreshToken']);


// Protected Routes
Route::middleware([StartSession::class, 'auth:api', 'check.token.validity'])->group(function () {

    // Authentication
    Route::post('logout', [LogoutController::class, 'logout'])->middleware('csrf.token');

    // User Dashboard
    Route::put('dashboard', [DashboardController::class, 'update'])->middleware('csrf.token');

    // User Profile
    Route::get('me', [UserController::class, 'getProfile']);
    Route::get('photo', [UserController::class, 'getPhoto']);

    // Article Routes
    Route::prefix('articles')->group(function () {
        Route::get('/', [ArticleController::class, 'index']);
        Route::post('/', [ArticleController::class, 'store'])->middleware('csrf.token');
        Route::put('{id}', [ArticleController::class, 'update'])->middleware('csrf.token');
        Route::delete('{id}', [ArticleController::class, 'destroy'])->middleware('csrf.token');

        // Comments
        Route::prefix('{articleId}/comments')->group(function () {
            Route::post('/', [CommentController::class, 'store'])->middleware('csrf.token');
            Route::get('/', [CommentController::class, 'index']);
            Route::delete('{commentId}', [CommentController::class, 'destroy'])->middleware('csrf.token');
        });

        // Likes
        Route::prefix('{articleId}/likes')->group(function () {
            Route::post('/', [LikeController::class, 'store'])->middleware('csrf.token');
            Route::get('/', [LikeController::class, 'index']);
            Route::delete('/', [LikeController::class, 'destroy'])->middleware('csrf.token');
        });
    });

    // Category Routes
    Route::prefix('categories')->group(function () {
        Route::get('/', [CategoryController::class, 'index']);
        Route::post('/', [CategoryController::class, 'store'])->middleware('csrf.token');
        Route::get('{id}', [CategoryController::class, 'show']);
        Route::put('{id}', [CategoryController::class, 'update'])->middleware('csrf.token');
        Route::delete('{id}', [CategoryController::class, 'destroy'])->middleware('csrf.token');
    });

    // Tag Routes
    Route::prefix('tags')->group(function () {
        Route::get('/', [TagController::class, 'index']);
        Route::post('/', [TagController::class, 'store'])->middleware('csrf.token');
        Route::get('{tag}', [TagController::class, 'show']);
        Route::delete('{tag}', [TagController::class, 'destroy'])->middleware('csrf.token');
    });

});

