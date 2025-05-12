<?php

namespace App\Http\Middleware\MiddlewareToken;

use Closure;
use App\Models\UserToken;
use Tymon\JWTAuth\Facades\JWTAuth;
use Illuminate\Http\Request;

class VerifyStoredToken
{
    public function handle(Request $request, Closure $next)
    {
        $token = JWTAuth::getToken();

        if (!$token || !UserToken::where('token', $token)->exists()) {
            return response()->json(['message' => 'Unauthorized or token not stored'], 401);
        }

        return $next($request);
    }
}


