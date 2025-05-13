<?php

namespace App\Http\Controllers\LoginRegister;

use Illuminate\Http\Request;
use App\Http\Controllers\Controller;
use Tymon\JWTAuth\Facades\JWTAuth;
use App\Models\UserToken;
use Carbon\Carbon;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Facades\Log;

class LoginController extends Controller
{
    public function login(Request $request)
    {
        // Validate input
        $validator = Validator::make($request->all(), [
            'email' => 'required|email',
            'password' => 'required|string|min:6',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'error' => 'Validation failed',
                'messages' => $validator->errors()
            ], 422);
        }

        // Validate credentials
        $credentials = $request->only('email', 'password');

        try {
            if (!$token = JWTAuth::attempt($credentials)) {
                return response()->json([
                    'error' => 'Invalid credentials',
                    'message' => 'Email or password is incorrect'
                ], 401);
            }

            Log::info('Login attempt successful', [
                'user_id' => auth()->id(),
                'email' => $request->email
            ]);

            try {
                // Delete old tokens
                UserToken::where('user_id', auth()->id())->delete();
                Log::info('Old tokens deleted successfully');

                // Set token expiration (1 hour for access token)
                $tokenExpiration = now()->addHour();

                // Save new token
                UserToken::create([
                    'user_id' => auth()->id(),
                    'token' => $token,
                    'expires_at' => $tokenExpiration
                ]);
                Log::info('New token saved successfully');

                // Create refresh token with longer expiration
                $refreshToken = JWTAuth::setToken($token)->refresh();
                Log::info('Refresh token created successfully');

                return response()->json([
                    'access_token' => $token,
                    'token_type' => 'bearer',
                ])->cookie(
                    'refresh_token', $refreshToken, 60 * 24 * 7, // 7 days
                    '/', null, true, true, false, 'Strict'
                );

            } catch (\Exception $e) {
                Log::error('Token creation failed', [
                    'error' => $e->getMessage(),
                    'trace' => $e->getTraceAsString()
                ]);
                throw $e;
            }

        } catch (\Exception $e) {
            Log::error('Authentication failed', [
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString()
            ]);
            return response()->json([
                'error' => 'Authentication failed',
                'message' => 'Could not create token'
            ], 500);
        }
    }
}

