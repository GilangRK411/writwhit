<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up()
    {
        Schema::create('book_likes', function (Blueprint $table) {
            $table->id();  // ID like
            $table->unsignedBigInteger('user_id');
            $table->unsignedBigInteger('book_id');
            $table->timestamps();  // Tanggal buat dan update

            // Relasi dengan tabel users
            $table->foreign('user_id')->references('id')->on('users')->onDelete('cascade');

            // Relasi dengan tabel articles
            $table->foreign('book_id')->references('id')->on('books')->onDelete('cascade');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('book_likes');
    }
};
