<?php

namespace App\Http\Middleware\MiddlewareToken;

use Closure;
use App\Models\UserToken;
use Illuminate\Http\Request;
use Carbon\Carbon;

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

        // Cek apakah token ada di database dan belum expired
        $userToken = UserToken::where('token', $token)
            ->where('expires_at', '>', now())
            ->first();

        // Token harus persis sama dengan yang ada di database dan belum expired
        if (!$userToken || $userToken->token !== $token) {
            return response()->json(['error' => 'Unauthorized or token expired'], 401);
        }

        // Lanjutkan request jika token valid
        return $next($request);
    }
}