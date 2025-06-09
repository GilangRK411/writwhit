<?php

namespace App\Http\Middleware\MiddlewareToken;

use Closure;
use Illuminate\Http\Request;

class InjectAccessTokenFromCookie
{
    public function handle(Request $request, Closure $next)
    {
        if (!$request->headers->has('Authorization') && $request->cookies->has('access_token')) {
            $token = $request->cookie('access_token');
            if (!preg_match('/^[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+\.[A-Za-z0-9-_]*$/', $token)) {
                return response()->json(['error' => 'Invalid token format'], 401);
            }
            $request->headers->set('Authorization', 'Bearer ' . $token);
        }
        return $next($request);
    }
}
