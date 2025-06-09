<?php

namespace App\Http\Middleware\MiddlewareRateLimit;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Cache\RateLimiter;
use Illuminate\Support\Facades\Log;

class RateLimitMiddleware
{
    protected $limiter;

    public function __construct(RateLimiter $limiter)
    {
        $this->limiter = $limiter;
    }

    public function handle(Request $request, Closure $next)
    {
        $key = $request->ip() . '|' . $request->path();

        if ($this->limiter->tooManyAttempts($key, 60)) { // 60 requests per minute
            Log::warning('Rate limit exceeded', [
                'ip' => $request->ip(),
                'path' => $request->path()
            ]);

            return response()->json([
                'error' => 'Too many requests',
                'retry_after' => $this->limiter->availableIn($key)
            ], 429);
        }

        $this->limiter->hit($key);
        return $next($request);
    }
}
