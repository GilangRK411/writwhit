<?php

namespace App\Http\Middleware\MiddlewareSecurity;

use Closure;
use Illuminate\Http\Request;

class SanitizeRequestMiddleware
{
    public function handle(Request $request, Closure $next)
    {
        $input = $request->all();

        array_walk_recursive($input, function (&$value) {
            if (is_string($value)) {
                $value = htmlspecialchars($value, ENT_QUOTES, 'UTF-8');
                $value = strip_tags($value);
            }
        });

        $request->merge($input);
        return $next($request);
    }
}
