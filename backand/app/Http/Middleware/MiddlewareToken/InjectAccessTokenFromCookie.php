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
            $request->headers->set('Authorization', 'Bearer ' . $token);
        }
        return $next($request);
    }
}
