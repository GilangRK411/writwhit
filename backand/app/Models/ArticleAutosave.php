<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ArticleAutosave extends Model
{
    protected $fillable = ['user_id', 'article_id', 'title', 'content'];

    public function article()
    {
        return $this->belongsTo(Article::class);
    }
}