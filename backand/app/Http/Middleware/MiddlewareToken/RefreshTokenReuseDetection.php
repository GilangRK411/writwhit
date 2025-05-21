<?php

namespace App\Http\Middleware\MiddlewareToken;

use Closure;
use Illuminate\Http\Request;
use App\Models\RefreshToken;
use Illuminate\Support\Facades\Log;

class RefreshTokenReuseDetection
{
    public function handle(Request $request, Closure $next)
    {
        $rawRefreshToken = $request->cookie('refresh_token');

        if (!$rawRefreshToken) {
            return response()->json(['error' => 'Session expired'], 401);
        }

        $hashedToken = hash('sha256', $rawRefreshToken);
        $tokenRecord = RefreshToken::where('refresh_token', $hashedToken)->first();

        if (!$tokenRecord || $tokenRecord->used) {
            if ($tokenRecord) {
                // Invalidate all tokens for this user (security response to reuse detection)
                RefreshToken::where('user_id', $tokenRecord->user_id)->update(['used' => true]);
                Log::warning("Refresh token reuse detected — invalidating all tokens for user_id: {$tokenRecord->user_id}");
            }

            return response()->json([
                'error' => 'Refresh token reuse detected. All sessions have been invalidated. Please log in again.'
            ], 401);
        }

        return $next($request);
    }
}
