<?php

namespace App\Models\Articles;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use App\Models\Articles\Article;

class ArticleAutosave extends Model
{
    protected $fillable = ['user_id', 'article_id', 'title', 'content', 'arcs_id'];

    public function article()
    {
        return $this->belongsTo(Article::class);
    }
}
