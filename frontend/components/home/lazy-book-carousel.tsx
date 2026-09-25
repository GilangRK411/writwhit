"use client";

import { useEffect, useRef, useState } from "react";
import { BookCarousel } from "@/components/home/book-carousel";
import type { BookResponse } from "@/types/api";

// ─── LazyBookCarousel ──────────────────────────────────────────────────────
interface LazyBookCarouselProps {
  title: string;
  subtitle?: string;
  queryFn: () => Promise<BookResponse[]>;
  queryKey: readonly (string | number)[];
  variant: "cover" | "meta";
}

export function LazyBookCarousel({
  title,
  subtitle,
  queryFn,
  queryKey,
  variant,
}: LazyBookCarouselProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          observer.disconnect();
        }
      },
      {
        rootMargin: "200px",
      }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref}>
      <BookCarousel
        title={title}
        subtitle={subtitle}
        queryFn={queryFn}
        queryKey={queryKey}
        variant={variant}
        enabled={inView}
      />
    </div>
  );
}
