<?php

namespace App\Models\Books;

use Illuminate\Database\Eloquent\Model;
use App\Models\Books\Book;
use App\Models\Pivot\BookCategoryPivot;
use App\Models\Users\User;

class BookCategory extends Model
{
    protected $table = 'book_categories';
    protected $fillable = ['name', 'book_use_count'];

    public function book()
    {
        return $this->belongsToMany(Book::class, 'book_pivot_category', 'book_category_id', 'book_id')

            ->withTimestamps()
            ->using(BookCategoryPivot::class);
    }

    public function getRouteKeyName()
    {
        return 'name';
    }

    // Method untuk increment counter
    public function incrementBookUseCount()
    {
        $this->increment('book_use_count');
    }

    // Method untuk decrement counter
    public function decrementBookUseCount()
    {
        $this->decrement('book_use_count');
    }

    public function users()
    {
        return $this->belongsToMany(User::class, 'user_category_preference_books');
    }

}
