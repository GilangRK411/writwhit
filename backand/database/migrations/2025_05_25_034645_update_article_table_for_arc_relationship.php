<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('articles', function (Blueprint $table) {
            // Hapus kolom user_id
            $table->dropColumn('user_id');

            // Tambah kolom arc_id dan relasi ke arcs
            $table->foreignId('arcs_id')->after('id')->constrained('arcs')->onDelete('cascade');
        });
    }

    public function down(): void
    {
        Schema::table('articles', function (Blueprint $table) {
            // Rollback: hapus arc_id dan kembalikan user_id
            $table->dropForeign(['arcs_id']);
            $table->dropColumn('arcs_id');

            $table->foreignId('user_id')->after('id')->constrained('users')->onDelete('cascade');
        });
    }
};
