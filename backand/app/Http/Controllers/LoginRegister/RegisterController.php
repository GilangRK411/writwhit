<?php

namespace App\Http\Controllers\LoginRegister;

use App\Models\Users\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use App\Http\Controllers\Controller;

class RegisterController extends Controller
{
    public function register(Request $request)
    {
        $validatedData = $request->validate([
            'name' => 'required|string|max:255',
            'username' => 'required|string|max:255|unique:users',
            'email' => 'required|email|unique:users',
            'password' => 'required|string|min:6',
            'birthdate' => 'nullable|date',
            'photo' => 'nullable|string',
            'category_preferences' => 'nullable|array',
            'category_preferences.*' => 'exists:book_categories,id',
        ]);

        if (!empty($validatedData['photo'])) {
            if (!preg_match('/^data:image\/(\w+);base64,/', $validatedData['photo'])) {
                return response()->json(['error' => 'Invalid base64 image format'], 422);
            }
        }

        $user = User::create([
            'name' => $validatedData['name'],
            'username' => $validatedData['username'],
            'email' => $validatedData['email'],
            'password' => Hash::make($validatedData['password']),
            'birthdate' => $validatedData['birthdate'] ?? null,
            'photo' => $validatedData['photo'] ?? null,
        ]);

        if (!empty($validatedData['category_preferences'])) {
            $user->categoryPreferences()->sync($validatedData['category_preferences']);
        }

        return response()->json(['message' => 'User registered successfully'], 201);
    }

}
