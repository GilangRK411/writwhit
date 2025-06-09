<?php

namespace App\Models\Paragraphs;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use App\Models\Users\User;
use App\Models\Paragraphs\Paragraph;

class ParagraphComment extends Model
{
    use HasFactory;

    protected $table = 'paragraph_comments';

    protected $fillable = [
        'paragraph_id',
        'user_id',
        'parent_id',
        'content',
    ];
    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function replies()
    {
        return $this->hasMany(ParagraphComment::class, 'parent_id');
    }

    public function parent()
    {
        return $this->belongsTo(ParagraphComment::class, 'parent_id');
    }

    public function paragraph()
    {
        return $this->belongsTo(Paragraph::class);
    }

}