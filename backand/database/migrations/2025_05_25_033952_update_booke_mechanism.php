<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up()
    {
        Schema::rename('article_categories', 'book_categories');
        Schema::rename('article_tags', 'book_tags');
    }

    public function down()
    {
        Schema::rename('book_categories', 'article_categories');
        Schema::rename('book_tags', 'article_tags');
    }
};
