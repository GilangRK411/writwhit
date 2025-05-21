<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up()
    {
        Schema::create('article_autosaves', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('article_id')->nullable()->constrained('articles')->cascadeOnDelete();
            $table->string('title');
            $table->text('content');
            $table->timestamp('last_updated_at')->useCurrent();
            $table->timestamps();

            // Index untuk pencarian cepat
            $table->index(['user_id', 'article_id']);
        });
    }

    public function down()
    {
        Schema::dropIfExists('article_autosaves');
    }
};
