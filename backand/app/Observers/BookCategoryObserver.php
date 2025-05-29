<?php

namespace App\Observers;

use App\Models\Books\BookCategory;

class BookCategoryObserver
{
    // Trigger ketika relasi many-to-many di-attach (menambahkan kategori ke buku)
    public function attached($pivotEvent)
    {
        if ($pivotEvent->relationName === 'books') {
            $category = BookCategory::find($pivotEvent->parentId);
            $category->increment('book_use_count');
        }
    }

    // Trigger ketika relasi many-to-many di-detach (menghapus kategori dari buku)
    public function detached($pivotEvent)
    {
        if ($pivotEvent->relationName === 'books') {
            $category = BookCategory::find($pivotEvent->parentId);
            $category->decrement('book_use_count');
        }
    }

    // Untuk kasus sync (replace semua kategori buku)
    public function synced($pivotEvent)
    {
        if ($pivotEvent->relationName === 'books') {
            $category = BookCategory::find($pivotEvent->parentId);
            $category->update([
                'book_use_count' => $category->books()->count()
            ]);
        }
    }
}