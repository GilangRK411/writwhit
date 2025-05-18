<?php

namespace App\Http\Middleware\MiddlewareToken;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

class InjectAccessTokenFromCookie
{
    public function handle(Request $request, Closure $next)
    {
        // Log all cookies received in the request
        Log::info('All cookies in request:', $request->cookies->all());

        // Existing logic...
        if (!$request->headers->has('Authorization') && $request->cookies->has('access_token')) {
            $token = $request->cookie('access_token');
            Log::info('Injecting access_token from cookie', ['token' => $token]);
            $request->headers->set('Authorization', 'Bearer ' . $token);
        }
        return $next($request);
    }
}
