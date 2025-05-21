<?php

namespace App\Http\Controllers\Token;

use Illuminate\Http\Request;
use App\Http\Controllers\Controller;
use Tymon\JWTAuth\Facades\JWTAuth;
use App\Models\UserToken;
use App\Models\RefreshToken;
use Illuminate\Support\Str;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\DB;

class RefreshTokenController extends Controller
{
    public function refreshToken(Request $request)
    {
        $rawRefreshToken = $request->cookie('refresh_token');

        if (!$rawRefreshToken) {
            return response()->json(['error' => 'Session expired'], 401);
        }

        $hashedRefreshToken = hash('sha256', $rawRefreshToken);

        return DB::transaction(function () use ($hashedRefreshToken, $request) {
            // Atomic update to avoid race condition
            $updated = RefreshToken::where('refresh_token', $hashedRefreshToken)
                ->where('used', false)
                ->where('expires_at', '>', now())
                ->lockForUpdate()
                ->update(['used' => true]);

            if ($updated === 0) {
                return response()->json(['error' => 'Invalid or expired refresh token'], 401);
            }

            $tokenRecord = RefreshToken::where('refresh_token', $hashedRefreshToken)->firstOrFail();
            $user = $tokenRecord->user;

            // Validate IP & User-Agent consistency (optional for added security)
            if (
                $tokenRecord->ip_address !== $request->ip() ||
                $tokenRecord->user_agent !== $request->userAgent()
            ) {
                Log::warning("Environment mismatch on refresh request for user_id: {$user->id}");
                return response()->json(['error' => 'Token environment mismatch'], 401);
            }

            $accessToken = $request->cookie('access_token');
            $userTokenRecord = UserToken::where('user_id', $user->id)->first();
            $shouldRefreshAccessToken = !$accessToken ||
                !$userTokenRecord ||
                $userTokenRecord->token !== $accessToken ||
                $userTokenRecord->expires_at <= now();

            if ($shouldRefreshAccessToken) {
                $accessToken = JWTAuth::fromUser($user);
                UserToken::updateOrCreate(
                    ['user_id' => $user->id],
                    [
                        'token' => $accessToken,
                        'expires_at' => now()->addHour(),
                    ]
                );
            }

            $newRefreshToken = Str::random(64);
            $hashedNewRefreshToken = hash('sha256', $newRefreshToken);

            RefreshToken::create([
                'user_id'     => $user->id,
                'refresh_token' => $hashedNewRefreshToken,
                'expires_at'  => now()->addDays(7),
                'ip_address'  => $request->ip(),
                'user_agent'  => $request->userAgent(),
            ]);

            return response()->json([
                'session_id' => $accessToken,
                'type' => 'bearer',
            ])
            ->cookie('access_token', $accessToken, 45, '/', null, app()->environment('production'), true, false, 'Strict')
            ->cookie('refresh_token', $newRefreshToken, 60 * 24, '/', null, app()->environment('production'), true, false, 'Strict');
        });
    }
}
