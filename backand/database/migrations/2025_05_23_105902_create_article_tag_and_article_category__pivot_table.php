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
        Schema::create('article_pivot_tag', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('article_id');
            $table->unsignedBigInteger('article_tag_id');
            $table->timestamps();

            $table->foreign('article_id')
                  ->references('id')
                  ->on('articles')
                  ->onDelete('cascade');

            $table->foreign('article_tag_id')
                  ->references('id')
                  ->on('article_tags')
                  ->onDelete('cascade');
        });

        // Tabel pivot untuk many-to-many relationship antara artikel dan kategori
        Schema::create('article_pivot_category', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('article_id');
            $table->unsignedBigInteger('article_category_id');
            $table->timestamps();

            $table->foreign('article_id')
                  ->references('id')
                  ->on('articles')
                  ->onDelete('cascade');

            $table->foreign('article_category_id')
                  ->references('id')
                  ->on('article_categories')
                  ->onDelete('cascade');
        });

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('article_pivot_tag');
        Schema::dropIfExists('article_pivot_tag');
    }
};
