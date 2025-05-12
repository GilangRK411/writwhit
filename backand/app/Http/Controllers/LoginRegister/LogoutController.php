<?php

namespace App\Http\Controllers\LoginRegister;

use Tymon\JWTAuth\Facades\JWTAuth;
use App\Models\UserToken;
use App\Http\Controllers\Controller;

class LogoutController extends Controller
{
    public function logout()
    {
        $token = JWTAuth::getToken();

        // Hapus token dari database
        UserToken::where('token', $token)->delete();

        // Invalidate token di sisi JWT
        JWTAuth::invalidate($token);

        return response()->json(['message' => 'Successfully logged out']);
    }
}
