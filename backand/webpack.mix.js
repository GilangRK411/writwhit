import { postCss } from 'laravel-mix';

postCss('resources/css/app.css', 'public/css', [
  require('tailwindcss'),
]);
