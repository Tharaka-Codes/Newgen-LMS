"use client";

import * as React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "sonner";

export const AnimationContext = React.createContext<React.ReactNode>(null);

export function Providers({ children, animation }: { children: React.ReactNode; animation: React.ReactNode }) {
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AnimationContext.Provider value={animation}>{children}</AnimationContext.Provider>
        <Toaster
          position="top-center"
          richColors
          closeButton
          toastOptions={{
            className: "text-base font-medium rounded-2xl",
          }}
        />
      </TooltipProvider>
    </QueryClientProvider>
  );
}
