<?php

namespace App\Providers;



use App\Models\Articles\ArticleComment;
use App\Policies\Article\ArticleCommentPolicy;
use App\Models\Articles\ArticleLike;
use App\Policies\Article\ArticleLikePolicy;
use App\Models\Books\BookComment;
use App\Policies\Books\BookCommentPolicy;
use App\Models\Books\BookLike;
use App\Policies\Books\BookLikePolicy;
use App\Models\Books\BookRating;
use App\Policies\Books\BookRatingPolicy;
use Illuminate\Foundation\Support\Providers\AuthServiceProvider as ServiceProvider;

class AuthServiceProvider extends ServiceProvider
{
    /**
     * The model to policy mappings for the application.
     *
     * @var array<class-string, class-string>
     */
    protected $policies = [
        BookComment::class => BookCommentPolicy::class,
        BookLike::class => BookLikePolicy::class,
        BookRating::class => BookRatingPolicy::class,
        ArticleComment::class => ArticleCommentPolicy::class,
        ArticleLike::class => ArticleLikePolicy::class,
    ];

    /**
     * Register any authentication / authorization services.
     */
    public function boot(): void
    {
        $this->registerPolicies();

        //
    }
}
