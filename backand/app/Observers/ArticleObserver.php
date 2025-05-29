<?php

namespace App\Observers;

use App\Models\Articles\Article;

class ArticleObserver
{
    /**
     * Handle the Article "created" event.
     */
    public function created(Article $article): void
    {
        if ($article->book) {
            $article->book->update([
                'total_articles' => $article->book->articles()->count()
            ]);
        }
    }

    /**
     * Handle the TravelArticle "deleted" event.
     */
    public function deleted(Article $article): void
    {
        if ($article->book) {
            $article->book->update([
                'total_articles' => $article->book->articles()->count()
            ]);
        }
    }
}

