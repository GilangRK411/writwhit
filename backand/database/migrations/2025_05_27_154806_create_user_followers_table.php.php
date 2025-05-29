<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up()
    {
        Schema::create('user_followers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->onDelete('cascade'); // yang di-follow
            $table->foreignId('follower_id')->constrained('users')->onDelete('cascade'); // yang follow
            $table->timestamps();

            $table->unique(['user_id', 'follower_id']); // agar tidak dobel follow
        });
    }

    public function down()
    {
        Schema::dropIfExists('user_followers');
    }
};
