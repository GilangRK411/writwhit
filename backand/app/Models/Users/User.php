<?php

namespace App\Models\Users;

use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Tymon\JWTAuth\Contracts\JWTSubject;
use App\Models\Articles\Article;
use App\Models\Users\UserFollower;
use App\Models\Books\Book;
use App\Models\Books\BookCategory;

class User extends Authenticatable implements JWTSubject
{
    use Notifiable;

    protected $fillable = [
        'name',
        'email',
        'password',
        'username',
        'birthdate',
        'photo',
        'about',
        'location',
        'social_media',
        'personal_website',
        'book_count',
    ];

    protected $hidden = [
        'password',
        'remember_token',
        'email_verified_at',
    ];

    public function getJWTIdentifier()
    {
        return $this->getKey();
    }

    public function getJWTCustomClaims()
    {
        return [];
    }

    public function articles()
    {
        return $this->hasMany(Article::class);
    }

    public function books()
    {
        return $this->hasMany(Book::class);
    }

    public function booksCount()
    {
        return $this->books()->count();
    }

    public function followers()
    {
        return $this->hasMany(UserFollower::class, 'user_id');
    }

    public function following()
    {
        return $this->belongsToMany(User::class, 'user_followers', 'follower_id', 'user_id');
    }
    public function categoryPreferences()
    {
        return $this->belongsToMany(BookCategory::class, 'user_category_preference_books');
    }

}
