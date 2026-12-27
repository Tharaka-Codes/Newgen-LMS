"use client";

import { useContext } from "react";
import { useAnimationPreference } from "@/components/layout/animationPreference";
import { AnimationContext } from "@/components/layout/Providers";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  const animation = useContext(AnimationContext);
  const preference = useAnimationPreference();
  return <>{preference !== undefined && preference !== "off" && animation}{children}</>;
}
