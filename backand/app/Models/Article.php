<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use App\Models\Tag;
use App\Models\ArticlePhoto;
use App\Models\ArticleAutosave;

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

    public function tags()
    {
        return $this->belongsToMany(Tag::class);
    }

    public function comments()
    {
        return $this->hasMany(Comment::class);
    }

    public function likes()
    {
        return $this->hasMany(Like::class);
    }

    public function categories()
    {
        return $this->belongsTo(Category::class, 'article_category');
    }

}


