<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up()
    {
        Schema::table('articles', function (Blueprint $table) {
            // Hapus kolom photo (akan dipindahkan ke tabel terpisah)
            $table->dropColumn('photo');

            // Tambahkan kolom published_at
            $table->timestamp('published_at')->nullable()->after('updated_at');
        });
    }

    public function down()
    {
        Schema::table('articles', function (Blueprint $table) {
            // Kembalikan kolom photo (string)
            $table->string('photo')->nullable();

            // Hapus kolom published_at
            $table->dropColumn('published_at');
        });
    }
};
