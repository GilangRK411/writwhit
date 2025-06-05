<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

class AddAboutToUsersTable extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->text('about')->nullable()->after('photo');
            $table->string('location')->nullable()->after('about');
            $table->string('social_media')->nullable()->after('location');
            $table->string('personal_website')->nullable()->after('social_media');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('about');
            $table->dropColumn('location');
            $table->dropColumn('social_media');
            $table->dropColumn('personal_website');
        });
    }
}

