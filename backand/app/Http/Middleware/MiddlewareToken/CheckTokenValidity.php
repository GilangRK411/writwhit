<?php

namespace App\Http\Middleware\MiddlewareToken;

use Closure;
use Tymon\JWTAuth\Facades\JWTAuth;
use App\Models\UserToken;
use Illuminate\Http\Request;

class CheckTokenValidity
{
    /**
     * Handle an incoming request.
     *
     * @param  \Illuminate\Http\Request  $request
     * @param  \Closure  $next
     * @return mixed
     */
    public function handle(Request $request, Closure $next)
    {
        // Ambil token dari header Authorization
        $token = $request->bearerToken();

        // Jika tidak ada token dalam request, kembalikan response error
        if (!$token) {
            return response()->json(['error' => 'Token not provided'], 401);
        }

        try {
            // Cek apakah token valid dan mendapatkan data pengguna
            $user = JWTAuth::authenticate($token);

            // Jika token tidak valid atau user tidak ditemukan
            if (!$user) {
                return response()->json(['error' => 'Unauthorized'], 401);
            }

            // Lanjutkan request jika token valid
            return $next($request);
        } catch (\Tymon\JWTAuth\Exceptions\TokenExpiredException $e) {
            // Jika token kedaluwarsa, coba untuk memperbarui token menggunakan refresh token
            $refreshToken = $request->cookie('refresh_token');

            if ($refreshToken) {
                try {
                    // Verifikasi refresh token dan mendapatkan access token baru
                    $newAccessToken = JWTAuth::refresh($refreshToken);

                    // Hapus refresh token lama dan set refresh token baru ke cookie
                    $newRefreshToken = JWTAuth::refresh($newAccessToken);

                    // Kirim access token baru bersama dengan refresh token baru ke client
                    return response()->json([
                        'access_token' => $newAccessToken,
                        'token_type' => 'bearer',
                    ])->cookie('refresh_token', $newRefreshToken, 60 * 60 * 24, null, null, true, true)->withSameSite('Strict');
                } catch (\Exception $e) {
                    return response()->json(['error' => 'Unable to refresh token'], 401);
                }
            } else {
                return response()->json(['error' => 'Refresh token not provided'], 401);
            }
        } catch (\Exception $e) {
            return response()->json(['error' => 'Token validation failed'], 401);
        }
    }
}




