<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up()
    {
        Schema::create('book_ratings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('book_id')->constrained('books')->onDelete('cascade');
            $table->foreignId('user_id')->constrained('users')->onDelete('cascade');
            $table->tinyInteger('rating')->unsigned()->between(1, 5);
            $table->timestamps();

            $table->unique(['book_id', 'user_id']); // Satu user hanya bisa rating sekali per buku
        });
    }

    public function down()
    {
        Schema::dropIfExists('book_ratings');
    }
};