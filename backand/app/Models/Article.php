<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use App\Models\ArticleTag;
use App\Models\ArticlePhoto;
use App\Models\ArticleAutosave;
use App\Models\ArticleCategory;
use App\Models\ArticleComment;
use App\Models\ArticleLike;

class Article extends Model
{
    use HasFactory;

    protected $fillable = [
        'title', 'content', 'published_at', 'user_id', 'category_id',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function photos()
    {
        return $this->hasMany(ArticlePhoto::class);
    }

    public function autosaves()
    {
        return $this->hasMany(ArticleAutosave::class);
    }

    public function comments()
    {
        return $this->hasMany(ArticleComment::class);
    }

    public function likes()
    {
        return $this->hasMany(ArticleLike::class);
    }

    public function categories()
    {
        return $this->belongsToMany(ArticleCategory::class, 'article_pivot_category', 'article_id', 'article_category_id');
    }

    public function tags()
    {
        return $this->belongsToMany(ArticleTag::class, 'article_pivot_tag', 'article_id', 'article_tag_id');
    }
}


