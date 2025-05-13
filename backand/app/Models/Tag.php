<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Tag extends Model
{
    use HasFactory;

    protected $fillable = ['name'];

    // Relasi: Setiap tag bisa dimiliki oleh banyak artikel
    public function articles()
    {
        return $this->belongsToMany(Article::class);
    }
}

