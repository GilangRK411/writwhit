<?php

namespace App\Http\Controllers\Article\Books;

use App\Models\Books\Book;
use App\Models\Books\BookPhoto;
use App\Models\Books\BookCharacter;
use App\Models\Books\BookTags;
use App\Events\BookRead;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;
use App\Http\Controllers\Controller;
use Illuminate\Support\Facades\DB;
use MicrosoftAzure\Storage\Blob\BlobRestProxy;
use MicrosoftAzure\Storage\Common\Exceptions\ServiceException;
use Illuminate\Support\Facades\Log;
use App\Models\Books\BookRating;

class BookController extends Controller
{
    private $azureBlobClient;

    public function __construct()
    {
        $this->azureBlobClient = BlobRestProxy::createBlobService(
            env('AZURE_STORAGE_CONNECTION_STRING')
        );
    }

    // GET list of book with filters
    public function index(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'category_id' => 'nullable|integer|exists:book_categories,id',
            'tag_id' => 'nullable|integer|exists:book_tags,id',
            'per_page' => 'nullable|integer|min:1|max:100',
            'search' => 'nullable|string|max:255',
            'target_audience' => 'nullable|string|in:teen,young_adult,adult',
            'age_rating' => 'nullable|integer|in:0,1',
            'min_rating' => 'nullable|numeric|min:1|max:5',
        ]);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 400);
        }

        $query = Book::with([
            'tags',
            'photos',
            'user',
            'category',
            'characters',
            'ratings' => function($query) {
                $query->select('book_id', DB::raw('AVG(rating) as average_rating'))
                      ->groupBy('book_id');
            }
        ])
        ->orderBy('created_at', 'desc');

        // Apply filters
        if ($request->has('category_id')) {
            $query->whereHas('category', function ($q) use ($request) {
                $q->where('book_categories.id', $request->category_id);
            });
        }

        if ($request->has('tag_id')) {
            $query->whereHas('tags', function ($q) use ($request) {
                $q->where('book_tags.id', $request->tag_id);
            });
        }

        if ($request->has('search')) {
            $query->where('title', 'like', '%' . $request->search . '%');
        }

        if ($request->has('target_audience')) {
            $query->where('target_audience', $request->target_audience);
        }

        if ($request->has('age_rating')) {
            $query->where('age_rating', $request->age_rating);
        }

        if ($request->has('min_rating')) {
            $query->whereHas('ratings', function($q) use ($request) {
                $q->select('book_id')
                  ->groupBy('book_id')
                  ->havingRaw('AVG(rating) >= ?', [$request->min_rating]);
            });
        }

        $perPage = $request->per_page ?? 10;
        $books = $query->paginate($perPage);

        $books->getCollection()->transform(function ($book) {
            $book->average_rating = $book->ratings->isEmpty() ? 0 : $book->ratings->first()->average_rating;
            unset($book->ratings);
            return $book;
        });

        return response()->json([
            'books' => $books->items(),
            'pagination' => [
                'total' => $books->total(),
                'per_page' => $books->perPage(),
                'current_page' => $books->currentPage(),
                'last_page' => $books->lastPage(),
            ]
        ]);
    }

    // Upload book photo to Azure
    private function uploadBookPhotoToAzure($file, $bookId)
    {
        try {
            $fileName = 'books-photos/' . $bookId . '/' . uniqid() . '.' . $file->extension();

            $this->azureBlobClient->createBlockBlob(
                env('AZURE_STORAGE_CONTAINER'),
                $fileName,
                fopen($file->getRealPath(), 'r')
            );

            return $fileName;
        } catch (ServiceException $e) {
            Log::error('Azure upload error: ' . $e->getMessage());
            return null;
        }
    }

    // Upload character photo to Azure
    private function uploadCharacterPhotoToAzure($file, $bookId)
    {
        try {
            $fileName = 'characters-photos/' . $bookId . '/' . uniqid() . '.' . $file->extension();

            $this->azureBlobClient->createBlockBlob(
                env('AZURE_STORAGE_CONTAINER'),
                $fileName,
                fopen($file->getRealPath(), 'r')
            );

            return $fileName;
        } catch (ServiceException $e) {
            return null;
        }
    }

    // STORE new book
    public function store(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'title' => 'required|string|max:255',
            'description' => 'required|string',
            'language' => 'required|string|max:255',
            'target_audience' => 'required|string|in:teen,young_adult,adult',
            'age_rating' => 'required|integer|in:0,1',
            'photos' => 'nullable|array|max:5',
            'photos.*' => 'image|mimes:jpeg,png,jpg,gif,webp|max:5120',
            'tags' => 'nullable|array|max:10',
            'tags.*' => 'string|max:255',
            'category' => 'required|array|min:1|max:3',
            'category.*' => 'integer|exists:book_categories,id',
            'characters' => 'nullable|string',
        ]);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 422);
        }

        DB::beginTransaction();
        try {
            // Create book
            $book = Book::create([
                'title' => $request->title,
                'description' => $request->description,
                'language' => $request->language,
                'user_id' => auth()->id(),
                'photos' => null,
                'total_read' => 0,
                'total_articles' => 0,
                'visibility' => $request->visibility ?? 1.0,
                'target_audience' => $request->target_audience,
                'age_rating' => $request->age_rating,
            ]);

            // Attach category
            $book->category()->sync($request->category);

            // Upload and save book photos
            if ($request->hasFile('photos')) {
                $uploadedPhotos = [];
                foreach ($request->file('photos') as $index => $photo) {
                    $path = $this->uploadBookPhotoToAzure($photo, $book->id);
                    if (!$path) throw new \Exception('Failed to upload book photo');
                    $uploadedPhotos[] = [
                        'book_id' => $book->id,
                        'path' => $path,
                        'order' => $index,
                    ];
                    if ($index === 0) {
                        $book->update(['photos' => $path]);
                    }
                }
                BookPhoto::insert($uploadedPhotos);
            }

            // Sync tags
            if ($request->tags) {
                $tagIds = [];
                foreach ($request->tags as $tagName) {
                    $tag = BookTags::firstOrCreate(['name' => $tagName]);
                    $tagIds[] = $tag->id;
                }
                $book->tags()->sync($tagIds);
            }

            // Ambil data karakter dari JSON
            $characters = json_decode($request->characters, true);

            if ($characters) {
                foreach ($characters as $index => $characterData) {
                    if (empty($characterData['name'])) {
                        continue; // Skip karakter tanpa nama
                    }
                    $character = new BookCharacter([
                        'book_id' => $book->id,
                        'name' => $characterData['name'],
                        'role' => $characterData['role'] ?? null,
                        'description' => $characterData['description'] ?? null,
                    ]);

                    // Ambil file foto karakter jika ada
                    $photoFile = $request->file("character_photos.$index");
                    if ($photoFile && $photoFile->isValid()) {
                        $path = $this->uploadCharacterPhotoToAzure($photoFile, $book->id);
                        if (!$path) throw new \Exception('Failed to upload character photo');
                        $character->path = $path;
                    }

                    $character->save();
                }
            }

            DB::commit();

            return response()->json([
                'message' => 'Book published successfully!',
                'book' => $book->load('tags', 'photos', 'category', 'characters')
            ], 201);

        } catch (\Exception $e) {
            DB::rollBack();
            Log::error('Book store error: ' . $e->getMessage());
            return response()->json([
                'error' => 'Failed to publish book. Please try again.',
                'details' => $e->getMessage()
            ], 500);
        }
    }

    // SHOW book details
    public function show($id)
    {
        $book = Book::with([
                'tags',
                'photos',
                'user',
                'category',
                'characters',
                'ratings' => function($query) {
                    $query->select('book_id', DB::raw('AVG(rating) as average_rating'), DB::raw('COUNT(*) as total_ratings'))
                          ->groupBy('book_id');
                }
            ])
            ->findOrFail($id);

        // Hitung average rating
        $book->average_rating = $book->ratings->isEmpty() ? 0 : round($book->ratings->first()->average_rating, 1);
        $book->total_ratings = $book->ratings->isEmpty() ? 0 : $book->ratings->first()->total_ratings;
        unset($book->ratings);

        // Cek rating user yang sedang login
        if (auth()->check()) {
            $userRating = BookRating::where('book_id', $book->id)
                ->where('user_id', auth()->id())
                ->first();

            $book->user_rating = $userRating ? $userRating->rating : null;
        }

        // Tambahkan user_photo_url jika ada
        $user = $book->user;
        if ($user && $user->photo) {
            $user->user_photo_url = 'https://medriumstorage.blob.core.windows.net/user-photos/' . $user->photo;
        } else if ($user) {
            $user->user_photo_url = null;
        }

        // Dispatch BookRead event
        event(new BookRead($book));

        return response()->json([
            'book' => $book
        ]);
    }
}
