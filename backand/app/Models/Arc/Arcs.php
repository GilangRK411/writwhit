<?php

namespace App\Models\Arc;

use Illuminate\Database\Eloquent\Model;
use App\Models\Users\User;
use App\Models\Books\Book;
use App\Models\Articles\Article;

class Arcs extends Model
{
    protected $fillable = [
        'books_id',
        'title',
        'summary',
        'order_number',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function book() {
        return $this->belongsTo(Book::class, 'books_id');
    }

    public function articles()
    {
        return $this->hasMany(Article::class, 'arcs_id');
    }
}
