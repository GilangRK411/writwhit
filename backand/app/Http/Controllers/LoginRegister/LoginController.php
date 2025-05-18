<?php

namespace App\Http\Controllers\LoginRegister;

use Illuminate\Http\Request;
use App\Http\Controllers\Controller;
use Tymon\JWTAuth\Facades\JWTAuth;
use App\Models\UserToken;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Facades\Log;
use App\Models\RefreshToken;
use Illuminate\Support\Str;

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
                RefreshToken::where('user_id', auth()->id())->delete();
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

                // Create secure random refresh token
                $refreshToken = Str::random(64);
                $hashedRefreshToken = hash('sha256', $refreshToken);
                $refreshTokenExpiration = now()->addDays(7);

                // Store refresh token in DB
                RefreshToken::create([
                    'user_id' => auth()->id(),
                    'refresh_token' => $hashedRefreshToken,
                    'expires_at' => $refreshTokenExpiration,
                    'ip_address' => $request->ip(),
                    'user_agent' => $request->userAgent(),
                ]);
                Log::info('Refresh token created and stored successfully');

                return response()->json([
                    'message' => 'Login successful',
                ])->cookie(
                    'access_token', $token, 45,
                    '/', null, app()->environment('production'), true, false, 'Strict'
                )->cookie(
                    'refresh_token', $refreshToken, 60 * 24,
                    '/', null, app()->environment('production'), true, false, 'Strict'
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

