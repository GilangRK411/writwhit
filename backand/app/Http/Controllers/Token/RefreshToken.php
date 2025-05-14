<?php

namespace App\Http\Controllers\Token;

use Illuminate\Http\Request;
use App\Http\Controllers\Controller;
use Tymon\JWTAuth\Facades\JWTAuth;
use Tymon\JWTAuth\Exceptions\JWTException;
use Tymon\JWTAuth\Exceptions\TokenExpiredException;
use App\Models\UserToken;
use Illuminate\Support\Facades\Log;

class RefreshToken extends Controller
{
    public function refreshToken(Request $request)
    {
        try {
            // Get refresh token from cookie
            $refreshToken = $request->cookie('refresh_token');

            if (!$refreshToken) {
                return response()->json(['error' => 'Session expired'], 401);
            }

            // Set the refresh token and create new access token
            JWTAuth::setToken($refreshToken);
            $newAccessToken = JWTAuth::refresh();

            // Create new refresh token
            $newRefreshToken = JWTAuth::setToken($newAccessToken)->refresh();

            // Update token in database
            UserToken::where('token', $refreshToken)->update([
                'token' => $newAccessToken,
                'expires_at' => now()->addHour()
            ]);

            Log::info('Session refreshed successfully');

            return response()->json([
                'session_id' => $newAccessToken,
                'type' => 'bearer',
            ])->cookie(
                'refresh_token', $newRefreshToken, 60 * 24 * 7, // 7 days
                '/', null, app()->environment('production'), true, false, 'Strict'
            );

        } catch (TokenExpiredException $e) {
            Log::error('Session expired', ['error' => $e->getMessage()]);
            return response()->json(['error' => 'Session expired'], 401);
        } catch (JWTException $e) {
            Log::error('Invalid session', ['error' => $e->getMessage()]);
            return response()->json(['error' => 'Invalid session'], 401);
        }
    }
}
