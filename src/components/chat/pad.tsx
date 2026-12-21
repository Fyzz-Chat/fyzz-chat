"use client";

import { useParams } from "next/navigation";
import { type ReactNode, useRef } from "react";
import { useSlideFromPreviousPosition } from "@/hooks/use-slide-from-previous-position";
import { cn } from "@/lib/utils";

export default function Pad({ children }: Readonly<{ children: ReactNode }>) {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const ref = useRef<HTMLDivElement>(null);
  useSlideFromPreviousPosition(ref, id ? "bottom" : "center");

  return (
    <div ref={ref} className={cn("md:px-4", !id && "relative flex flex-1 items-start")}>
      {children}
    </div>
  );
}
