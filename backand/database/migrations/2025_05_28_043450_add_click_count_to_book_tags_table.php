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
        Schema::table('book_tags', function (Blueprint $table) {
            $table->integer('click_count')->default(0)->after('name');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down()
    {
        Schema::table('book_tags', function (Blueprint $table) {
            $table->dropColumn('click_count');
        });
    }
};
