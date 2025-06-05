<?php

namespace App\Services;

use MicrosoftAzure\Storage\Blob\BlobRestProxy;

class AzureStorageService {
    protected $blobClient;

    public function __construct() {
        $this->blobClient = BlobRestProxy::createBlobService(
            env('AZURE_STORAGE_CONNECTION_STRING')
        );
    }

    public function upload($file, $directory = '') {
        $fileName = $directory . '/' . uniqid() . '.' . $file->extension();

        $this->blobClient->createBlockBlob(
            env('AZURE_STORAGE_CONTAINER'),
            $fileName,
            fopen($file->getRealPath(), 'r')
        );
        return $fileName;
    }

    public function delete($filename)
    {
        $container = env('AZURE_STORAGE_CONTAINER');
        $this->blobClient->deleteBlob($container, $filename);
    }
}