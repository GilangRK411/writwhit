<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up()
    {
        // Step 1: Rename the column
        Schema::table('books', function (Blueprint $table) {
            $table->renameColumn('rating', 'age_rating');
        });

        // Step 2: Set NULLs to 0 before altering column
        DB::table('books')->whereNull('age_rating')->update(['age_rating' => 0]);

        // Step 3: Change type and constraints
        Schema::table('books', function (Blueprint $table) {
            $table->tinyInteger('age_rating')
                  ->default(0)
                  ->comment('0: Aman, 1: Dewasa')
                  ->change();
        });
    }

    public function down()
    {
        // Revert type back to double and nullable
        Schema::table('books', function (Blueprint $table) {
            $table->double('age_rating')->nullable()->change();
        });

        // Rename back to 'rating'
        Schema::table('books', function (Blueprint $table) {
            $table->renameColumn('age_rating', 'rating');
        });
    }
};


