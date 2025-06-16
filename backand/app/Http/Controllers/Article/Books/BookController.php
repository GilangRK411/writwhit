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
    public function show($bookId)
    {
        // Gunakan select() untuk hanya mengambil kolom yang diperlukan
        $book = Book::with([
                'tags:id,name',
                'photos:id,book_id,path,order',
                'user:id,name,photo',
                'category:id,name',
                'characters:id,book_id,name,role,description,path',
                'ratings' => function($query) {
                    $query->select('book_id', DB::raw('AVG(rating) as average_rating'), DB::raw('COUNT(*) as total_ratings'))
                          ->groupBy('book_id');
                }
            ])
            ->select('books.*') // Tambahkan kolom spesifik jika perlu
            ->findOrFail($bookId);

        // Hitung average rating
        $book->average_rating = $book->ratings->isEmpty() ? 0 : round($book->ratings->first()->average_rating, 1);
        $book->total_ratings = $book->ratings->isEmpty() ? 0 : $book->ratings->first()->total_ratings;
        unset($book->ratings);

        // Cek rating user yang sedang login
        if (auth()->check()) {
            $userRating = BookRating::where('book_id', $book->id)
                ->where('user_id', auth()->id())
                ->first(['rating']);

            $book->user_rating = $userRating ? $userRating->rating : null;
        }

        // Tambahkan user_photo_url jika ada
        if ($book->user && $book->user->photo) {
            $book->user->user_photo_url = env('AZURE_STORAGE_URL') . '/user-photos/' . $book->user->photo;
        }

        // Dispatch BookRead event
        event(new BookRead($book));

        return response()->json([
            'book' => $book
        ]);
    }
    public function userBooks(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'per_page' => 'nullable|integer|min:1|max:100',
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
                    $query->select('book_id', DB::raw('AVG(rating) as average_rating'), DB::raw('COUNT(*) as total_ratings'))
                          ->groupBy('book_id');
                }
            ])
            ->where('user_id', auth()->id())
            ->orderBy('created_at', 'desc');

        $perPage = $request->per_page ?? 10;
        $books = $query->paginate($perPage);

        $books->getCollection()->transform(function ($book) {
            $book->average_rating = $book->ratings->isEmpty() ? 0 : round($book->ratings->first()->average_rating, 1);
            $book->total_ratings = $book->ratings->isEmpty() ? 0 : $book->ratings->first()->total_ratings;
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

    // UPDATE book
    public function update(Request $request, $bookId)
    {
        $book = Book::where('id', $bookId)
                    ->where('user_id', auth()->id())
                    ->firstOrFail();

        $validator = Validator::make($request->all(), [
            'title' => 'sometimes|required|string|max:255',
            'description' => 'sometimes|required|string',
            'language' => 'sometimes|required|string|max:255',
            'target_audience' => 'sometimes|required|string|in:teen,young_adult,adult',
            'age_rating' => 'sometimes|required|integer|in:0,1',
            'photos' => 'nullable|array|max:5',
            'photos.*' => 'image|mimes:jpeg,png,jpg,gif,webp|max:5120',
            'tags' => 'nullable|array|max:10',
            'tags.*' => 'string|max:255',
            'category' => 'sometimes|required|array|min:1|max:3',
            'category.*' => 'integer|exists:book_categories,id',
            'characters' => 'nullable|string',
            'deleted_photo_ids' => 'nullable|array',
            'deleted_photo_ids.*' => 'integer|exists:book_photos,id,book_id,'.$bookId,
            'deleted_character_ids' => 'nullable|array',
            'deleted_character_ids.*' => 'integer|exists:book_characters,id,book_id,'.$bookId,
        ]);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 422);
        }

        DB::beginTransaction();
        try {
            // Update basic book info
            $bookData = [];
            if ($request->has('title')) $bookData['title'] = $request->title;
            if ($request->has('description')) $bookData['description'] = $request->description;
            if ($request->has('language')) $bookData['language'] = $request->language;
            if ($request->has('target_audience')) $bookData['target_audience'] = $request->target_audience;
            if ($request->has('age_rating')) $bookData['age_rating'] = $request->age_rating;

            if (!empty($bookData)) {
                $book->update($bookData);
            }

            // Update category if provided
            if ($request->has('category')) {
                $book->category()->sync($request->category);
            }

            // Handle photo deletions
            if ($request->has('deleted_photo_ids')) {
                $photosToDelete = BookPhoto::where('book_id', $book->id)
                                        ->whereIn('id', $request->deleted_photo_ids)
                                        ->get();

                foreach ($photosToDelete as $photo) {
                    try {
                        $this->azureBlobClient->deleteBlob(
                            env('AZURE_STORAGE_CONTAINER'),
                            $photo->path
                        );
                    } catch (ServiceException $e) {
                        Log::error('Failed to delete Azure blob: ' . $e->getMessage());
                    }
                    $photo->delete();
                }

                // Update main photo if it was deleted
                if ($photosToDelete->contains('path', $book->photos)) {
                    $newMainPhoto = BookPhoto::where('book_id', $book->id)->first();
                    $book->update(['photos' => $newMainPhoto ? $newMainPhoto->path : null]);
                }
            }

            // Upload and save new book photos
            if ($request->hasFile('photos')) {
                $existingPhotosCount = BookPhoto::where('book_id', $book->id)->count();
                $uploadedPhotos = [];

                foreach ($request->file('photos') as $index => $photo) {
                    $path = $this->uploadBookPhotoToAzure($photo, $book->id);
                    if (!$path) throw new \Exception('Failed to upload book photo');

                    $uploadedPhotos[] = [
                        'book_id' => $book->id,
                        'path' => $path,
                        'order' => $existingPhotosCount + $index,
                    ];

                    // Set first uploaded photo as main if no main photo exists
                    if (empty($book->photos)) {
                        $book->update(['photos' => $path]);
                    }
                }

                BookPhoto::insert($uploadedPhotos);
            }

            // Update tags if provided
            if ($request->has('tags')) {
                $tagIds = [];
                foreach ($request->tags as $tagName) {
                    $tag = BookTags::firstOrCreate(['name' => $tagName]);
                    $tagIds[] = $tag->id;
                }
                $book->tags()->sync($tagIds);
            }

            // Handle character deletions
            if ($request->has('deleted_character_ids')) {
                $charactersToDelete = BookCharacter::where('book_id', $book->id)
                                                ->whereIn('id', $request->deleted_character_ids)
                                                ->get();

                foreach ($charactersToDelete as $character) {
                    if ($character->path) {
                        try {
                            $this->azureBlobClient->deleteBlob(
                                env('AZURE_STORAGE_CONTAINER'),
                                $character->path
                            );
                        } catch (ServiceException $e) {
                            Log::error('Failed to delete character photo from Azure: ' . $e->getMessage());
                        }
                    }
                    $character->delete();
                }
            }

            // Handle character updates/additions
            if ($request->has('characters')) {
                $characters = json_decode($request->characters, true);

                foreach ($characters as $index => $characterData) {
                    if (empty($characterData['name'])) {
                        continue; // Skip characters without name
                    }

                    // Update existing character or create new one
                    if (isset($characterData['id'])) {
                        $character = BookCharacter::where('book_id', $book->id)
                                                ->where('id', $characterData['id'])
                                                ->first();

                        if ($character) {
                            $character->update([
                                'name' => $characterData['name'],
                                'role' => $characterData['role'] ?? null,
                                'description' => $characterData['description'] ?? null,
                            ]);
                        }
                    } else {
                        $character = new BookCharacter([
                            'book_id' => $book->id,
                            'name' => $characterData['name'],
                            'role' => $characterData['role'] ?? null,
                            'description' => $characterData['description'] ?? null,
                        ]);

                        $character->save();
                    }

                    // Handle character photo upload if provided
                    $photoFile = $request->file("character_photos.$index");
                    if ($photoFile && $photoFile->isValid()) {
                        // Delete old photo if exists
                        if ($character->path) {
                            try {
                                $this->azureBlobClient->deleteBlob(
                                    env('AZURE_STORAGE_CONTAINER'),
                                    $character->path
                                );
                            } catch (ServiceException $e) {
                                Log::error('Failed to delete old character photo: ' . $e->getMessage());
                            }
                        }

                        $path = $this->uploadCharacterPhotoToAzure($photoFile, $book->id);
                        if (!$path) throw new \Exception('Failed to upload character photo');
                        $character->update(['path' => $path]);
                    }
                }
            }

            DB::commit();

            return response()->json([
                'message' => 'Book updated successfully!',
                'book' => $book->fresh(['tags', 'photos', 'category', 'characters'])
            ]);

        } catch (\Exception $e) {
            DB::rollBack();
            Log::error('Book update error: ' . $e->getMessage());
            return response()->json([
                'error' => 'Failed to update book. Please try again.',
                'details' => $e->getMessage()
            ], 500);
        }
    }
}

