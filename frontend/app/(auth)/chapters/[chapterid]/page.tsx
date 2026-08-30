"use client";

import { useParams } from "next/navigation";
import { ChapterView } from "@/components/chapter/chapter-view";

export default function ChapterPage() {
  const params = useParams<{
    chapterId?: string;
    chapterid?: string;
  }>();

  const chapterId = params?.chapterId || params?.chapterid || "";

  if (!chapterId) {
    return null;
  }

  return <ChapterView chapterId={chapterId} />;
}
