<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

class CreateParagraphVersionHistoryTable extends Migration
{
    public function up()
    {
        Schema::create('paragraph_version_history', function (Blueprint $table) {
            $table->id();

            // nullable, karena sebelum publish bisa kosong
            $table->foreignId('paragraph_id')->nullable()->constrained('paragraphs')->onDelete('cascade');
            $table->foreignId('user_id')->nullable()->constrained('users')->onDelete('set null');

            $table->integer('version_number');
            $table->json('data');
            $table->string('type', 255);
            $table->integer('order')->default(0);
            $table->enum('source', ['manual', 'autosave', 'publish', 'restore'])->default('autosave');
            $table->string('temp_id')->nullable();

            $table->timestamps();

            $table->index('paragraph_id');
            $table->index('temp_id');
        });
    }

    public function down()
    {
        Schema::dropIfExists('paragraph_version_history');
    }
}
