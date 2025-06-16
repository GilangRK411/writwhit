<?php

use Illuminate\Support\Facades\Route;
use Illuminate\Session\Middleware\StartSession;
use App\Http\Controllers\LoginRegister\LoginController;
use App\Http\Controllers\LoginRegister\LogoutController;
use App\Http\Controllers\LoginRegister\RegisterController;
use App\Http\Controllers\Token\RefreshTokenController;
use App\Http\Controllers\User\UserController;
use App\Http\Controllers\User\UserFollowerController;
// Profile
use App\Http\Controllers\Profile\UserProfileController;
// Article
use App\Http\Controllers\Article\Write\ArticleController;
use App\Http\Controllers\Article\Write\ArticleCommentController;
use App\Http\Controllers\Article\Write\ArticleLikeController;
use App\Http\Controllers\Article\Write\ArticleAutoSaveController;
// Paragraphs
use App\Http\Controllers\Article\Paragraphs\ParagraphController;
use App\Http\Controllers\Article\Paragraphs\ParagraphCommentController;
use App\Http\Controllers\Article\Paragraphs\ParagraphDraftController;
// Books
use App\Http\Controllers\Article\books\BookController;
use App\Http\Controllers\Article\books\BookCategoryController;
use App\Http\Controllers\Article\books\BookCommentController;
use App\Http\Controllers\Article\books\BookLikeController;
use App\Http\Controllers\Article\books\BookTagController;
use App\Http\Controllers\Article\books\BookRatingController;
// Arcs
use App\Http\Controllers\Article\Arcs\ArcController;
// Token
use App\Http\Controllers\Token\CsrfTokenController;


// CSRF Token Endpoint
Route::middleware([StartSession::class])->get('csrf-token', [CsrfTokenController::class, 'getToken']);

// Public Authentication Routes
Route::post('register', [RegisterController::class, 'register']);
Route::post('login', [LoginController::class, 'login']);

// Token Refresh
Route::middleware([StartSession::class, 'csrf.token'])->post('refresh', [RefreshTokenController::class, 'refreshToken']);


Route::get('books/category', [BookCategoryController::class, 'index']);

// Protected Routes
Route::middleware([StartSession::class, 'security.headers', 'sanitize.request', 'inject.access.token', 'check.token.validity', 'refresh.token.reuse.detection', 'rate.limit'])->group(function () {

    // Authentication
    Route::post('logout', [LogoutController::class, 'logout'])->middleware('csrf.token');

    // User Profile
    Route::get('me', [UserController::class, 'getProfile']);
    Route::get('photo', [UserController::class, 'getPhoto']);
    Route::get('top-authors', [UserController::class, 'getTopAuthors']);


    // Article Routes
    Route::prefix('article')->group(function () {
        Route::get('/', [ArticleController::class, 'index']);
        Route::post('/', [ArticleController::class, 'store'])->middleware('csrf.token');
        Route::put('{id}', [ArticleController::class, 'update'])->middleware('csrf.token');
        Route::delete('{id}', [ArticleController::class, 'destroy'])->middleware('csrf.token');

        // Comments
        Route::prefix('{articleId}/comments')->group(function () {
            Route::post('/', [ArticleCommentController::class, 'store'])->middleware('csrf.token');
            Route::get('/', [ArticleCommentController::class, 'index']);
            Route::delete('{commentId}', [ArticleCommentController::class, 'destroy'])->middleware('csrf.token');
        });

        // Likes
        Route::prefix('{articleId}/likes')->group(function () {
            Route::post('/', [ArticleLikeController::class, 'store'])->middleware('csrf.token');
            Route::get('/', [ArticleLikeController::class, 'index']);
            Route::delete('/', [ArticleLikeController::class, 'destroy'])->middleware('csrf.token');
        });

        // Article Auto Save
        Route::prefix('autosave')->group(function () {
            Route::post('/', [ArticleAutoSaveController::class, 'store'])->middleware('csrf.token');
            Route::get('/', [ArticleAutoSaveController::class, 'index']);
            Route::delete('/{id}', [ArticleAutoSaveController::class, 'destroy'])->middleware('csrf.token');
        });
    });

    Route::prefix('paragraphs')->group(function () {
        Route::get('/', [ParagraphController::class, 'index']);
        Route::post('/', [ParagraphController::class, 'store'])->middleware('csrf.token');
        Route::post('/bulk', [ParagraphController::class, 'bulkStore'])->middleware('csrf.token');
        Route::patch('{paragraph}', [ParagraphController::class, 'update'])->middleware('csrf.token');
        Route::delete('{paragraph}', [ParagraphController::class, 'destroy'])->middleware('csrf.token');

        // Route untuk save draft dengan article_id (untuk artikel baru)
        Route::post('/drafts/new', [ParagraphDraftController::class, 'storeDraftWithoutParagraph'])->middleware('csrf.token');

        // Route untuk update draft yang sudah ada
        Route::patch('/drafts/{draft}', [ParagraphDraftController::class, 'updateDraft'])->middleware('csrf.token');

        // Route untuk get single draft
        Route::get('/drafts/{draft}', [ParagraphDraftController::class, 'showDraft']);

        Route::prefix('{paragraph}')->group(function () {
            Route::get('/drafts', [ParagraphDraftController::class, 'index']);
            Route::post('/drafts', [ParagraphDraftController::class, 'store'])->middleware('csrf.token');
            Route::post('/restore-draft/{draft}', [ParagraphDraftController::class, 'restore'])->middleware('csrf.token');
        });

        Route::prefix('{paragraph}/comments')->group(function () {
            Route::post('/', [ParagraphCommentController::class, 'store'])->middleware('csrf.token');
            Route::get('/', [ParagraphCommentController::class, 'index']);
            Route::patch('{comment}', [ParagraphCommentController::class, 'update'])->middleware('csrf.token');
            Route::delete('{comment}', [ParagraphCommentController::class, 'destroy'])->middleware('csrf.token');
        });
    });


    // Books Routes
    Route::prefix('books')->group(function () {
        // Category Routes
        Route::prefix('category')->group(function () {
            Route::get('/popular', [BookCategoryController::class, 'popular']);
            Route::get('{bookId}', [BookCategoryController::class, 'show'])->where('bookId', '[0-9]+');
        });

        // Tag Routes
        Route::prefix('tags')->group(function () {
            Route::get('/', [BookTagController::class, 'index']);
            Route::post('/', [BookTagController::class, 'store']);
            Route::get('/search', [BookTagController::class, 'search']);
            Route::get('{book_tag}', [BookTagController::class, 'show']);
            Route::post('/{tag}/click', [BookTagController::class, 'incrementClick']);
        });

        Route::get('ratings', [BookRatingController::class, 'getUserRatings']);

        Route::get('/', [BookController::class, 'index']);
        Route::post('/', [BookController::class, 'store'])->middleware('csrf.token');
        Route::get('/user-books', [BookController::class, 'userBooks']);
        Route::put('{bookId}/edit', [BookController::class, 'update'])->middleware('csrf.token');
        Route::delete('{bookId}', [BookController::class, 'destroy'])->middleware('csrf.token');
        Route::get('{bookId}', [BookController::class, 'show']);

        // Comments
        Route::prefix('{bookId}/comments')->group(function () {
            Route::post('/', [BookCommentController::class, 'store'])->middleware('csrf.token');
            Route::get('/', [BookCommentController::class, 'index']);
            Route::delete('{commentId}', [BookCommentController::class, 'destroy'])->middleware('csrf.token');
        });

        // Likes
        Route::prefix('{bookId}/likes')->group(function () {
            Route::post('/', [BookLikeController::class, 'store'])->middleware('csrf.token');
            Route::get('/', [BookLikeController::class, 'index']);
            Route::delete('/', [BookLikeController::class, 'destroy'])->middleware('csrf.token');
        });

        // Ratings
        Route::prefix('{bookId}/ratings')->group(function () {
            Route::post('/', [BookRatingController::class, 'store'])->middleware('csrf.token');
            Route::get('/', [BookRatingController::class, 'index']);
            Route::delete('/', [BookRatingController::class, 'destroy'])->middleware('csrf.token');
        });

        // Arcs Routes
        Route::prefix('{bookId}/arcs')->group(function () {
            Route::get('/', [ArcController::class, 'index']);
            Route::post('/', [ArcController::class, 'store'])->middleware('csrf.token');
            Route::get('{arcId}', [ArcController::class, 'show']);
            Route::put('{arcId}', [ArcController::class, 'update'])->middleware('csrf.token');
            Route::delete('{arcId}', [ArcController::class, 'destroy'])->middleware('csrf.token');
        });
    });

    Route::prefix('user')->group(function () {
        Route::post('/follow/{userId}', [UserFollowerController::class, 'follow'])->middleware('csrf.token');
        Route::delete('/unfollow/{userId}', [UserFollowerController::class, 'unfollow'])->middleware('csrf.token');
        Route::get('/{userId}', [UserProfileController::class, 'show']);
        Route::put('/edit-profile/{userId}', [UserProfileController::class, 'update'])->middleware('csrf.token');
    });
});
