<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

class CreateUserReadingListTable extends Migration
{
    public function up(): void
    {
        Schema::create('user_reading_list', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->onDelete('cascade');
            $table->string('book_title');
            $table->string('author')->nullable();
            $table->date('added_at')->nullable();
            $table->boolean('finished')->default(false);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('user_reading_list');
    }
}

