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
        Schema::table('article_autosaves', function (Blueprint $table) {
            if (!Schema::hasColumn('article_autosaves', 'cover_photo')) {
                $table->text('cover_photo')->nullable();
            }
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('article_autosaves', function (Blueprint $table) {
            if (Schema::hasColumn('article_autosaves', 'cover_photo')) {
                $table->dropColumn('cover_photo');
            }
        });
    }
};
