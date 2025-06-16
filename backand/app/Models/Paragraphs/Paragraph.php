<?php

namespace App\Models\Paragraphs;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use App\Models\Articles\Article;
use App\Models\Paragraphs\ParagraphDraft;
use App\Models\Paragraphs\ParagraphComment;
class Paragraph extends Model
{
    use HasFactory;

    protected $fillable = [
        'article_id',
        'type',
        'data',
        'order',
    ];

    protected $casts = [
        'data' => 'array',
    ];

    public function article()
    {
        return $this->belongsTo(Article::class);
    }

    public function comments()
    {
        return $this->hasMany(ParagraphComment::class)->whereNull('parent_id');
    }

    public function drafts()
    {
        return $this->hasMany(ParagraphDraft::class);
    }

    public function currentDraft()
    {
        return $this->hasOne(ParagraphDraft::class)->where('is_current', true);
    }
}