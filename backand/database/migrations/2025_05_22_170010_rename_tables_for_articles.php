<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up()
    {
        Schema::rename('categories', 'article_categories');
        Schema::rename('likes', 'article_likes');
        Schema::rename('comments', 'article_comment');
        Schema::rename('tags', 'article_tags');
    }

    public function down()
    {
        Schema::rename('article_categories', 'categories');
        Schema::rename('article_likes', 'likes');
        Schema::rename('article_comment', 'comments');
        Schema::rename('article_tags', 'tags');
    }

};
