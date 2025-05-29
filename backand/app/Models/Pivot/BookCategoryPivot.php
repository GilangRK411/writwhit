<?php

namespace App\Models\Pivot;

use Illuminate\Database\Eloquent\Relations\Pivot;
use App\Models\Books\BookCategory;

class BookCategoryPivot extends Pivot
{
    protected $table = 'book_pivot_category'; // Nama tabel pivot

    public static function boot()
    {
        parent::boot();

        static::created(function ($pivot) {
            // Pastikan relasi dimuat
            $pivot->load('category');

            if ($pivot->category) {
                $pivot->category->increment('book_use_count');
            }
        });

        static::deleted(function ($pivot) {
            // Pastikan relasi dimuat
            $pivot->load('category');

            if ($pivot->category) {
                $pivot->category->decrement('book_use_count');
            }
        });
    }

    public function category()
    {
        return $this->belongsTo(BookCategory::class, 'book_category_id');
    }
}
