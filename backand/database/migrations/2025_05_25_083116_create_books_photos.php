<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up()
    {
        Schema::create('book_photos', function (Blueprint $table) {
            $table->id();
            $table->foreignId('book_id')->after('id')->constrained('books')->onDelete('cascade');
            $table->string('path');  // Kolom ini menyimpan PATH/URL foto
            $table->integer('order')->default(0);
            $table->timestamps();
        });
    }

    public function down()
    {
        Schema::dropIfExists('book_photos');
    }
};
