<?php

namespace App\Models\Books;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use App\Models\Books\BookTags;
use App\Models\Books\BookPhoto;
use App\Models\Books\BookCategory;
use App\Models\Books\BookComment;
use App\Models\Books\BookLike;
use App\Models\Books\BookCharacter;
use App\Models\Pivot\BookCategoryPivot;
use App\Models\Books\BookRating;
use App\Models\Articles\Article;
use App\Models\Users\User;
use App\Events\BookRead;

class Book extends Model
{
    use HasFactory;

    protected $fillable = [
        'title', 'description', 'language', 'user_id', 'total_read', 'total_articles', 'visibility', 'target_audience',
    ];

    protected $appends = ['rating', 'average_rating'];


    public function incrementRead()
    {
        $this->increment('total_read');
        event(new BookRead($this));
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function photos()
    {
        return $this->hasMany(BookPhoto::class);
    }

    public function comments()
    {
        return $this->hasMany(BookComment::class);
    }

    public function likes()
    {
        return $this->hasMany(BookLike::class);
    }

    public function category()
    {
        return $this->belongsToMany(BookCategory::class, 'book_pivot_category', 'book_id', 'book_category_id')
            ->withTimestamps()
            ->using(BookCategoryPivot::class);
    }
    public function tags()
    {
        return $this->belongsToMany(BookTags::class, 'book_pivot_tag', 'book_id', 'book_tag_id');
    }

    public function characters()
    {
        return $this->hasMany(BookCharacter::class);
    }

    public function articles()
    {
        return $this->hasMany(Article::class);
    }

    public function ratings()
    {
        return $this->hasMany(BookRating::class);
    }

    public function getRatingAttribute()
    {
        return $this->ratings()->avg('rating') ?? 0;
    }

    // Untuk menghitung rata-rata rating
    public function getAverageRatingAttribute()
    {
        return $this->ratings()->avg('rating');
    }
}


