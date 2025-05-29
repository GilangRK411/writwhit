<?php

namespace Database\Seeders;


// use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use App\Models\Books\BookCategory;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed the application's database.
     */
    public function run()
    {
        // Update semua book_use_count berdasarkan relasi
        $categories = BookCategory::withCount('books')->get();

        foreach ($categories as $category) {
            $category->update([
                'book_use_count' => $category->books_count
            ]);
        }
    }
}
