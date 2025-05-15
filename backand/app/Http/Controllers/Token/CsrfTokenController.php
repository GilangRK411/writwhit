<?php

namespace App\Http\Controllers\Token;

use Illuminate\Http\Request;
use Illuminate\Support\Str;
use App\Http\Controllers\Controller;

class CsrfTokenController extends Controller
{
    public function getToken(Request $request)
    {
        if (!$request->session()->has('csrf_token')) {
            $request->session()->put('csrf_token', Str::random(40));
        }
        return response()->json([
            'csrf_token' => $request->session()->get('csrf_token'),
        ]);
    }
}
