<?php

namespace App\Models\Books;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use App\Models\Books\Book;

class BookPhoto extends Model
{
    protected $table = 'book_photos';
    protected $fillable = ['book_id', 'path', 'order'];

    public function book()
    {
        return $this->belongsTo(Book::class);
    }
}
