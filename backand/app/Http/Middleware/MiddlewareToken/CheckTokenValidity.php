<?php

namespace App\Http\Middleware\MiddlewareToken;

use Closure;
use App\Models\UserToken;
use Illuminate\Http\Request;
use Carbon\Carbon;
use Illuminate\Support\Facades\Log;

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

        $token = $request->cookie('access_token');

        if (!$token) {
            return response()->json(['error' => 'Token not provided'], 401);
        }

        $userToken = UserToken::where('token', $token)
            ->where('expires_at', '>', now())
            ->first();


        if (!$userToken || $userToken->token !== $token) {
            return response()->json(['error' => 'Unauthorized or token expired'], 401);
        }

        // Set the authenticated user for the request
        $user = $userToken->user;
        if ($user) {
            auth()->setUser($user);
        }

        return $next($request);
    }
}
