<?php

namespace App\Models\Articles;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use App\Models\Articles\ArticlePhoto;
use App\Models\Articles\ArticleAutosave;
use App\Models\Articles\ArticleComment;
use App\Models\Articles\ArticleLike;
use App\Models\Books\Book;
use App\Models\Users\User;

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

    public function book()
{
    return $this->belongsTo(Book::class);
}
}


