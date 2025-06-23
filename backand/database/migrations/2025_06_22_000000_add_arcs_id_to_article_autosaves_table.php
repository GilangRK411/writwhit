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
            $table->unsignedBigInteger('arcs_id')->nullable()->after('article_id');
            $table->foreign('arcs_id')->references('id')->on('arcs')->onDelete('set null');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('article_autosaves', function (Blueprint $table) {
            $table->dropForeign(['arcs_id']);
            $table->dropColumn('arcs_id');
        });
    }
};
