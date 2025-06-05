<?php

namespace App\Models\Users;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class UserReadingList extends Model
{
    protected $table = 'user_reading_list';

    protected $fillable = [
        'user_id',
        'book_title',
        'author',
        'added_at',
        'finished',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
