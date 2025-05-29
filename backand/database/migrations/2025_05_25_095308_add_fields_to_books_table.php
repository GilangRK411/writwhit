<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('books', function (Blueprint $table) {
            $table->string('language')->nullable()->after('cover_image_url');
            $table->unsignedBigInteger('total_read')->default(0)->after('language');
            $table->unsignedInteger('total_articles')->default(0)->after('total_read');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('books', function (Blueprint $table) {
            $table->dropColumn(['language', 'total_read', 'total_articles']);
        });
    }
};
