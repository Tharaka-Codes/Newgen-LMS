import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { Fireworks } from "@/components/ui/fireworks";

import { Providers } from "@/components/layout/Providers";
import { APP_NAME } from "@/core/version";

const showFireworks = true;

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: `${APP_NAME} • Simple Learning Management`,
  description:
    "Clear, mobile-first learning management for centers, teachers, staff, and students.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f8f9f5",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={plusJakarta.variable}>
      <body className="min-h-dvh bg-background text-foreground font-sans">
        <Providers animation={showFireworks && (
          <Fireworks
            className="pointer-events-none fixed inset-0 z-10 h-dvh w-full motion-reduce:hidden print:hidden"
            colors={["--firework-1", "--firework-2", "--firework-3", "--firework-4", "--firework-5", "--firework-6"]}
            glow={1}
            intensity={2}
            lineWidth={1}
            seed={3}
            sparks={160}
            speed={0.4}
            trails={1}
          />
        )}>
          {children}
        </Providers>
      </body>
    </html>
  );
}
