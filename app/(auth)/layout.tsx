"use client";

import { useContext } from "react";
import { AnimationContext } from "@/components/layout/Providers";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  const animation = useContext(AnimationContext);
  return <>{animation}{children}</>;
}
