<?php

namespace App\Http\Controllers\Token;

use Illuminate\Http\Request;
use App\Http\Controllers\Controller;
use Tymon\JWTAuth\Facades\JWTAuth;
use App\Models\UserToken;
use Illuminate\Support\Facades\Log;
use App\Models\RefreshToken;
use Illuminate\Support\Str;

class RefreshTokenController extends Controller
{
    public function refreshToken(Request $request)
    {
        $refreshToken = $request->cookie('refresh_token');
        if (!$refreshToken) {
            return response()->json(['error' => 'Session expired'], 401);
        }

        $hashedToken = hash('sha256', $refreshToken);
        $tokenRecord = RefreshToken::where('refresh_token', $hashedToken)
            ->where('used', false)
            ->where('expires_at', '>', now())
            ->first();

        if (!$tokenRecord) {
            return response()->json(['error' => 'Invalid or expired refresh token'], 401);
        }

        // Mark the old token as used
        $tokenRecord->used = true;
        $tokenRecord->save();

        $user = $tokenRecord->user;

        $accessToken = $request->cookie('access_token');
        $userTokenRecord = UserToken::where('user_id', $user->id)->first();
        $shouldRefreshAccessToken = false;

        if (!$accessToken || !$userTokenRecord || $userTokenRecord->token !== $accessToken || $userTokenRecord->expires_at <= now()) {
            // Access token is missing, mismatched, or expired
            $shouldRefreshAccessToken = true;
        }

        if ($shouldRefreshAccessToken) {
            $accessToken = JWTAuth::fromUser($user);
            // Update access token in user_tokens table
            $userTokenRecord = UserToken::updateOrCreate(
                ['user_id' => $user->id],
                [
                    'token' => $accessToken,
                    'expires_at' => now()->addHour(),
                ]
            );
        }

        $newRefreshToken = Str::random(64);
        $hashedNewRefreshToken = hash('sha256', $newRefreshToken);

        // Store new refresh token in DB
        RefreshToken::create([
            'user_id' => $user->id,
            'refresh_token' => $hashedNewRefreshToken,
            'expires_at' => now()->addDays(7),
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        Log::info('Session refreshed successfully');

        return response()->json([
            'session_id' => $accessToken,
            'type' => 'bearer',
        ])->cookie(
            'access_token', $accessToken, 45,
            '/', null, app()->environment('production'), true, false, 'Strict'
        )->cookie(
            'refresh_token', $newRefreshToken, 60 * 24,
            '/', null, app()->environment('production'), true, false, 'Strict'
        );
    }
}
