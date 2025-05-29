<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // Tabel pivot untuk many-to-many relationship antara artikel dan tag
        Schema::create('book_pivot_tag', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('book_id');
            $table->unsignedBigInteger('book_tag_id');
            $table->timestamps();

            $table->foreign('book_id')
                  ->references('id')
                  ->on('books')
                  ->onDelete('cascade');

            $table->foreign('book_tag_id')
                  ->references('id')
                  ->on('book_tags')
                  ->onDelete('cascade');
        });

        // Tabel pivot untuk many-to-many relationship antara artikel dan kategori
        Schema::create('book_pivot_category', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('book_id');
            $table->unsignedBigInteger('book_category_id');
            $table->timestamps();

            $table->foreign('book_id')
                  ->references('id')
                  ->on('books')
                  ->onDelete('cascade');

            $table->foreign('book_category_id')
                  ->references('id')
                  ->on('book_categories')
                  ->onDelete('cascade');
        });

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('book_pivot_tag');
        Schema::dropIfExists('book_pivot_category');
    }
};
