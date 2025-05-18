<?php

namespace App\Http\Middleware\MiddlewareToken;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use App\Models\RefreshToken;
use Illuminate\Support\Facades\Log;

class RefreshTokenReuseDetection
{
    public function handle (Request $request, Closure $next) {
        $refreshToken = $request->cookie('refresh_token');
        if (!$refreshToken) {
            return response()->json(['error' => 'Session expired'], 401);
        }

        $hashedTken = hash('sha256', $refreshToken);
        $tokenRecord = RefreshToken::where('refresh_token', $hashedTken)->first();

        if (!$tokenRecord || $tokenRecord->used) {
            if ($tokenRecord) {
                RefreshToken::where('user_id', $tokenRecord->user_id)->update(['used' => true]);
                Log::warning('Refresh token reuse detected. All tokens invalidated for user_id: ' . $tokenRecord->user_id);
            }
            return response()->json(['error' => 'Refresh token reuse detected. All sessions invalidated. Please log in again.'], 401);
        }

        return $next($request);
    }
}
