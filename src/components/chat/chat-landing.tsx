"use client";

import { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { v4 as uuidv4 } from "uuid";
import type { PromptInputMessage } from "@/components/ai-elements/prompt-input";
import { FyzzLogo } from "@/components/fyzz-logo";
import { useChatInput } from "@/lib/contexts/chat-input-context";
import { useInitialMessage } from "@/lib/contexts/initial-message-context";
import { useModelStore } from "@/stores/model-store";

export default function ChatLanding({ projectId }: Readonly<{ projectId?: string }>) {
  const router = useRouter();
  const {
    setInitialMessage,
    setInitialModel,
    setInitialBrowse,
    setInitialFiles,
    setInitialProjectId,
  } = useInitialMessage();
  const setDefaultModel = useModelStore((state) => state.setDefaultModel);
  const userDefaultModelId = useModelStore((state) => state.userDefaultModelId);
  const { setHandlers, setStatus, browseRef } = useChatInput();
  const [nextId] = useState(() => uuidv4());

  // A full prefetch, so the first send doesn't wait on the server for the new route.
  // Next 16 exports no public option for it; a hidden <Link prefetch> never fired.
  useEffect(() => {
    router.prefetch(`/chat/${nextId}`, { kind: PrefetchKind.FULL });
  }, [router, nextId]);

  useEffect(() => {
    setDefaultModel(userDefaultModelId);
  }, [setDefaultModel, userDefaultModelId]);

  useEffect(() => {
    setStatus("ready");
    setHandlers({
      onSubmit: (message: PromptInputMessage) => {
        if (!message.text) return;
        const id = nextId;
        const currentModel = useModelStore.getState().model;
        const modelId = currentModel?.id;
        setInitialMessage(message.text);
        if (modelId) {
          setInitialModel(modelId);
        } else {
          setInitialModel(null);
        }
        setInitialBrowse(browseRef.current);
        setInitialFiles(message.files || []);
        if (projectId) {
          setInitialProjectId(projectId);
        }
        router.push(`/chat/${id}`);
      },
    });
  }, [
    router,
    setHandlers,
    setStatus,
    setInitialMessage,
    setInitialModel,
    setInitialBrowse,
    setInitialFiles,
    setInitialProjectId,
    browseRef,
    projectId,
    nextId,
  ]);

  return (
    <div className="flex h-full items-end justify-center">
      <FyzzLogo width={90} height={44} />
    </div>
  );
}
