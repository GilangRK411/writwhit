<?php

namespace App\Http\Controllers\LoginRegister;

use App\Http\Controllers\Controller;

class MeController extends Controller
{
    public function me()
    {
        return response()->json(auth()->user());
    }
}
