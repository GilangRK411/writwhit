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
        Schema::create('paragraph_drafts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('paragraph_id')->constrained('paragraphs')->onDelete('cascade');
            $table->foreignId('user_id')->constrained()->onDelete('cascade'); // who made the edit
            $table->json('data')->nullable(); // the draft content
            $table->string('type')->default('paragraph'); // same as paragraphs table
            $table->integer('order')->default(0); // same as paragraphs table
            $table->boolean('is_current')->default(false); // marks the most recent draft
            $table->boolean('is_autosave')->default(true); // distinguishes between autosaves and manual saves
            $table->timestamps();

            // Indexes for performance
            $table->index(['paragraph_id', 'is_current']);
            $table->index(['user_id', 'created_at']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('paragraph_drafts');
    }
};