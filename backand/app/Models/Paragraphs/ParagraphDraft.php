<?php

namespace App\Models\Paragraphs;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use App\Models\Users\User;

class ParagraphDraft extends Model
{
    use HasFactory;

    protected $table = 'paragraph_drafts';

    protected $fillable = [
        'paragraph_id',
        'user_id',
        'data',
        'type',
        'order',
        'is_current',
        'is_autosave',
        'temp_id',
    ];

    protected $casts = [
        'data' => 'array',
    ];

    public function paragraph()
    {
        return $this->belongsTo(Paragraph::class);
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
