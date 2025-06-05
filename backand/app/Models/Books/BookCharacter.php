<?php

namespace App\Models\Books;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use App\Models\Books\Book;

class BookCharacter extends Model
{
    protected $table = 'book_characters';

    protected $fillable = ['book_id', 'name', 'role', 'description', 'path'];

    public function book()
    {
        return $this->belongsTo(Book::class);
    }
}