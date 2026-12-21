import { Fraunces, Schibsted_Grotesk } from "next/font/google";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// Only the landing page uses these; declared here so chat pages don't preload them.
const fraunces = Fraunces({
  subsets: ["latin"],
  axes: ["opsz"],
  style: ["normal", "italic"],
  variable: "--font-fraunces",
  display: "swap",
});

const schibsted = Schibsted_Grotesk({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--font-schibsted",
  display: "swap",
});

export default function LandingLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className={cn("contents", fraunces.variable, schibsted.variable)}>
      {children}
    </div>
  );
}
