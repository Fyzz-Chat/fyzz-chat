"use client";

import { type ComponentProps, memo } from "react";
import { Streamdown } from "streamdown";
import { lazyCode, useMathPlugin } from "@/lib/markdown/plugins";
import { cn } from "@/lib/utils";

type ResponseProps = ComponentProps<typeof Streamdown>;

export const Response = memo(
  ({ className, ...props }: ResponseProps) => (
    <Streamdown
      plugins={{ math: useMathPlugin(props.children), code: lazyCode }}
      // TODO: Turn it on once citations are refactored
      linkSafety={{ enabled: false }}
      className={cn(className)}
      {...props}
    />
  ),
  (prevProps, nextProps) => prevProps.children === nextProps.children
);

Response.displayName = "Response";
