import type { ReactNode } from "react";
import ChatInput from "@/components/chat/chat-input";
import Pad from "@/components/chat/pad";

export default function ChatLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <>
      {/* basis-0 keeps a long chat from stretching the page; the input stays below it. */}
      <div className="flex min-h-0 flex-1 basis-0 flex-col">{children}</div>
      <Pad>
        <ChatInput />
      </Pad>
    </>
  );
}
