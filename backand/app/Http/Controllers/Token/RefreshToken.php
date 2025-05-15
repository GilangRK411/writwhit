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
            $refreshToken = $request->cookie('refresh_token');

            if (!$refreshToken) {
                return response()->json(['error' => 'Session expired'], 401);
            }

            // Decode refresh token untuk dapat user
            $payload = JWTAuth::setToken($refreshToken)->getPayload();
            $userId = $payload->get('sub'); // 'sub' biasanya berisi user ID

            // Generate new access token
            JWTAuth::setToken($refreshToken);
            $newAccessToken = JWTAuth::refresh();

            // Generate new refresh token from new access token
            $newRefreshToken = JWTAuth::setToken($newAccessToken)->refresh();

            // Update access token di database berdasarkan user id
            UserToken::where('user_id', $userId)->update([
                'token' => $newAccessToken,
                'expires_at' => now()->addHour(),
            ]);

            Log::info('Session refreshed successfully');

            return response()->json([
                'session_id' => $newAccessToken,
                'type' => 'bearer',
            ])->cookie(
                'refresh_token', $newRefreshToken, 60 * 24 * 7,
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
