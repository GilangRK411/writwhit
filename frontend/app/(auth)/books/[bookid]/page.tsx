import { BookDetailClient } from "./book-detail-client";

interface BookDetailPageProps {
  params: Promise<{ bookId?: string; bookid?: string }>;
}

export default async function BookDetailPage({ params }: BookDetailPageProps) {
  const resolved = await params;
  const bookId = resolved.bookId || resolved.bookid || "";
  return <BookDetailClient bookId={bookId} />;
}