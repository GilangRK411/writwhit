"use client";

import * as React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { precomputeFingerprint } from "@/lib/api/fingerprint";

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [client] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      })
  );
  React.useEffect(() => {
    precomputeFingerprint();
  }, []);

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
