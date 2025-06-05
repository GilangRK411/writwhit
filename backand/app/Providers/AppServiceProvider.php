<?php

namespace App\Providers;

use Illuminate\Support\ServiceProvider;
use App\Models\Articles\Article;
use App\Observers\ArticleObserver;
use App\Models\Books\Book;
use App\Models\Books\BookCategory;
use App\Observers\BookCategoryObserver;
use App\Models\Pivot\BookCategoryPivot;
use App\Observers\BookObserver;

class AppServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        Article::observe(ArticleObserver::class);
        BookCategory::observe(BookCategoryObserver::class);

        Book::resolveRelationUsing('categories', function ($bookModel) {
            return $bookModel->belongsToMany(BookCategory::class, 'book_pivot_category', 'book_id', 'book_category_id')
                ->withTimestamps()
                ->using(BookCategoryPivot::class);
        });

        Book::observe(BookObserver::class);
    }
}
