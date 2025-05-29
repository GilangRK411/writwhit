<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

class AddBookUseCountToBookCategoriesTable extends Migration
{
    public function up()
    {
        Schema::table('book_categories', function (Blueprint $table) {
            $table->integer('book_use_count')->default(0)->after('name');
        });
    }

    public function down()
    {
        Schema::table('book_categories', function (Blueprint $table) {
            $table->dropColumn('book_use_count');
        });
    }
}