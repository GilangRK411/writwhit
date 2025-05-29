<?php

namespace App\Models\Books;

use Illuminate\Database\Eloquent\Model;
use App\Models\Books\Book;

class BookTags extends Model
{
    protected $table = 'book_tags';
    
    protected $fillable = ['name', 'click_count'];

    public function book()
    {
        return $this->belongsToMany(Book::class, 'book_pivot_tag', 'book_tag_id', 'book_id');
    }

    public function getRouteKeyName()
    {
        return 'name';
    }
}

