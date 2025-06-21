<?php

namespace App\Models\Paragraphs;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use App\Models\Paragraphs\Paragraph;
use App\Models\Users\User;

class ParagraphVersionHistory extends Model
{
    use HasFactory;

    protected $table = 'paragraph_version_history';

    protected $fillable = [
        'paragraph_id',
        'user_id',
        'version_number',
        'data',
        'type',
        'order',
        'source',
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
