<?php

namespace App\Policies\Books;

use App\Models\Books\BookRating;
use App\Models\Users\User;
use Illuminate\Auth\Access\Response;

class BookRatingPolicy
{
    public function update(User $user, BookRating $rating)
    {
        return $user->id === $rating->user_id
            ? Response::allow()
            : Response::deny('Anda tidak memiliki izin untuk mengupdate rating ini.');
    }

    public function delete(User $user, BookRating $rating)
    {
        return $user->id === $rating->user_id
            ? Response::allow()
            : Response::deny('Anda tidak memiliki izin untuk menghapus rating ini.');
    }
}