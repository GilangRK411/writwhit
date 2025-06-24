<?php

namespace App\Models\Articles;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use App\Models\Paragraphs\Paragraph;
use App\Models\Articles\ArticleAutosave;
use App\Models\Articles\ArticleComment;
use App\Models\Articles\ArticleLike;
use App\Models\Books\Book;
use App\Models\Users\User;
use App\Models\Arc\Arcs;

class Article extends Model
{
    use HasFactory;

    protected $fillable = [
        'title', 'published_at', 'arcs_id', 'cover_photo',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function paragraphs()
    {
        return $this->hasMany(Paragraph::class);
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

    public function arc()
    {
        return $this->belongsTo(Arcs::class, 'arcs_id');
    }
}


