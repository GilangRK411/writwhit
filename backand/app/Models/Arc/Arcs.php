<?php

namespace App\Models\Arc;

use Illuminate\Database\Eloquent\Model;
use App\Models\User\User;
use App\Models\Article\Article;
use App\Models\Books\Books;

class Arcs extends Model
{
    protected $fillable = ['user_id', 'article_id', 'books_id', 'title', 'summary'];
}
