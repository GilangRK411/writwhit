<?php

namespace App\Http\Controllers\LoginRegister;

use App\Models\Users\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use App\Http\Controllers\Controller;
use App\Services\AzureStorageService;
use Illuminate\Support\Facades\Validator;

class RegisterController extends Controller
{
    private $azureStorageService;

    public function __construct()
    {
        $this->azureStorageService = new AzureStorageService();
    }

    public function register(Request $request)
    {
        $validatedData = $request->validate([
            'name' => 'required|string|max:255',
            'username' => 'required|string|max:255|unique:users',
            'email' => 'required|email|unique:users',
            'password' => 'required|string|min:6',
            'birthdate' => 'nullable|date',
            'photo' => 'nullable|image|mimes:jpeg,png,jpg,gif,webp|max:5120',
            'category_preferences' => 'nullable|array',
            'category_preferences.*' => 'exists:book_categories,id',
        ]);

        $photoPath = null;
        if ($request->hasFile('photo')) {
            $photoPath = $this->azureStorageService->upload($request->file('photo'), 'user-photos');
        }

        $user = User::create([
            'name' => $validatedData['name'],
            'username' => $validatedData['username'],
            'email' => $validatedData['email'],
            'password' => Hash::make($validatedData['password']),
            'birthdate' => $validatedData['birthdate'] ?? null,
            'photo' => $photoPath,
        ]);

        if (!empty($validatedData['category_preferences'])) {
            $user->categoryPreferences()->sync($validatedData['category_preferences']);
        }

        return response()->json(['message' => 'User registered successfully'], 201);
    }

}
