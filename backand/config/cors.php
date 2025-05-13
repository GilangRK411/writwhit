<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Cross-Origin Resource Sharing (CORS) Configuration
    |--------------------------------------------------------------------------
    |
    | Here you may configure your settings for cross-origin resource sharing
    | or "CORS". This determines what cross-origin operations may execute
    | in web browsers. You are free to adjust these settings as needed.
    |
    | To learn more: https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS
    |
    */

    'paths' => ['api/*', 'sanctum/csrf-cookie'],  // Menambahkan csrf-cookie untuk autentikasi Laravel Sanctum

    'allowed_methods' => ['*'],  // Mengizinkan semua metode HTTP (GET, POST, dll)

    'allowed_origins' => ['http://localhost:5173'],  // Gantilah dengan URL frontend kamu jika berbeda

    'allowed_origins_patterns' => [],

    'allowed_headers' => ['*'],  // Mengizinkan semua header

    'exposed_headers' => [],

    'max_age' => 0,

    'supports_credentials' => true,  // Setel ke true jika menggunakan cookies atau sesi

];
