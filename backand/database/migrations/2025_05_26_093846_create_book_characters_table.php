<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('book_characters', function (Blueprint $table) {
            $table->id();
            $table->foreignId('book_id')->after('id')->constrained('books')->onDelete('cascade');
            $table->string('name');
            $table->string('role')->nullable();
            $table->text('description')->nullable();
            $table->string('path')->nullable();

            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('book_characters');
    }
};

