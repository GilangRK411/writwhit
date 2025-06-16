<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('paragraphs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('article_id')->constrained('articles')->onDelete('cascade');
            $table->enum('type', ['paragraph', 'image', 'audio', 'quote', 'heading'])->default('paragraph');
            $table->json('data'); // bisa menyimpan text, url, caption, dll
            $table->unsignedInteger('order')->default(0); // urutan dalam artikel
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('paragraphs');
    }

};
