<?php

namespace App\Http\Middleware\MiddlewareToken;

use Closure;
use Illuminate\Http\Request;

class CsrfTokenMiddleware
{
    public function handle(Request $request, Closure $next)
    {
        if (in_array($request->method(), ['POST', 'PUT', 'DELETE'])) {
            $sessionToken = $request->session()->get('csrf_token');
            $headerToken = $request->header('X-CSRF-TOKEN');
            if (!$sessionToken || !$headerToken || !hash_equals($sessionToken, $headerToken)) {
                return response()->json(['error' => 'CSRF token mismatch'], 419);
            }
        }
        return $next($request);
    }
}
