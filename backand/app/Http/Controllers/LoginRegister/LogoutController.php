<?php

namespace App\Http\Controllers\LoginRegister;

use Tymon\JWTAuth\Facades\JWTAuth;
use App\Models\UserToken;
use App\Http\Controllers\Controller;
use App\Models\RefreshToken;


class LogoutController extends Controller
{
    public function logout()
    {
        $token = JWTAuth::getToken();
        $user = JWTAuth::authenticate();

        // Hapus token dari database
        UserToken::where('token', $token)->delete();
        RefreshToken::where('user_id', $user->id)->delete();

        // Invalidate token di sisi JWT
        JWTAuth::invalidate($token);

        return response()->json(['message' => 'Successfully logged out'])
            ->cookie('access_token', '', -1, '/', null, app()->environment('production'), true, false, 'Strict')
            ->cookie('refresh_token', '', -1, '/', null, app()->environment('production'), true, false, 'Strict');
    }
}
