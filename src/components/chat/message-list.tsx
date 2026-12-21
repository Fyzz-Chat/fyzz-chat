"use client";

import { useChat } from "@ai-sdk/react";
import { useQueryClient } from "@tanstack/react-query";
import { DefaultChatTransport } from "ai";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { v4 as uuidv4 } from "uuid";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import type { PromptInputMessage } from "@/components/ai-elements/prompt-input";
import { ChatLayoutWrapper } from "@/components/chat/chat-layout-wrapper";
import { ChatMessagesSkeleton } from "@/components/chat/chat-messages-skeleton";
import MessageItem from "@/components/chat/message-item";
import { Button } from "@/components/ui/button";
import { cancelDeepResearch, startDeepResearch } from "@/lib/actions/research";
import { useChatInput } from "@/lib/contexts/chat-input-context";
import { useChatLayout } from "@/lib/contexts/chat-layout-context";
import { useInitialMessage } from "@/lib/contexts/initial-message-context";
import { CHAT_SCROLLER_CLASS, MESSAGES_DEFAULT_LIMIT } from "@/lib/messages-window";
import {
  useAddMessage,
  useConversation,
  useCreateConversationOptimistic,
  useMessages,
  useUpdateConversationModel,
} from "@/lib/queries/conversations";
import { useOptimisticallyTrimMessagesUpToAnchor } from "@/lib/queries/messages";
import { useTRPC } from "@/lib/trpc/client";
import { cn, filterMessagesUpToAnchor, uploadFileParts } from "@/lib/utils";
import { useModelStore } from "@/stores/model-store";
import { useUploadStore } from "@/stores/upload-store";
import type { CustomUIMessage } from "@/types/chat";

const MESSAGE_WINDOW_SIZE = MESSAGES_DEFAULT_LIMIT;
const PENDING_ASSISTANT: CustomUIMessage = {
  id: "pending-assistant",
  role: "assistant",
  parts: [],
};

export default function ChatMessageList({ id }: Readonly<{ id: string }>) {
  const router = useRouter();
  const { layout } = useChatLayout();
  const providers = useModelStore((state) => state.providers);
  const model = useModelStore((state) => state.model);
  const setModel = useModelStore((state) => state.setModel);
  const updateModel = useUpdateConversationModel();
  const {
    setHandlers,
    setStatus,
    setAreFilesUploading,
    browseRef,
    reasoningEffortRef,
    deepResearchRef,
    setDeepResearch,
    setHasPendingResearch,
  } = useChatInput();
  const queryClient = useQueryClient();
  const trpc = useTRPC();
  const addMessage = useAddMessage(id);
  const createConversationOptimistic = useCreateConversationOptimistic();
  const {
    initialMessage,
    initialModel: contextInitialModel,
    initialFiles,
    initialProjectId,
    setInitialMessage,
    setInitialModel: setContextInitialModel,
    setInitialFiles,
    setInitialProjectId,
  } = useInitialMessage();
  const isNewConversation = Boolean(initialMessage);
  const conversationData = useConversation(id);
  const conversationTitle = conversationData.data?.title;
  const conversationProjectId =
    initialProjectId ?? conversationData.data?.projectId ?? undefined;
  useEffect(() => {
    if (typeof document === "undefined") return;
    document.title = conversationTitle ? `Fyzz chat - ${conversationTitle}` : "Fyzz chat";
  }, [conversationTitle]);
  const [persistedWindowLimit, setPersistedWindowLimit] = useState(MESSAGE_WINDOW_SIZE);

  const persistedMessagesData = useMessages(id, {
    refetchOnMount: !isNewConversation,
    page: 1,
    limit: persistedWindowLimit,
  });
  const persistedMessages = useMemo(() => {
    const raw = persistedMessagesData.data?.messages || [];
    return [...raw].sort(
      (a, b) =>
        (a.metadata?.sequence ?? Number.POSITIVE_INFINITY) -
        (b.metadata?.sequence ?? Number.POSITIVE_INFINITY)
    );
  }, [persistedMessagesData.data?.messages]);
  const hasMorePersistedMessages = Boolean(persistedMessagesData.data?.hasMore);
  const trimPersistedMessages = useOptimisticallyTrimMessagesUpToAnchor(id);

  const showMessagesSkeleton = persistedMessagesData.isPending && !isNewConversation;
  const isLoadingOlderMessages =
    persistedMessagesData.isFetching && !persistedMessagesData.isPending;
  const hasSentInitial = useRef(false);
  // useChat reports "ready" before onFinish has written the message to the cache;
  // until that write lands, the finished message is not an orphan.
  const persistingIds = useRef(new Set<string>());
  const nextMessageId = useRef<string>(uuidv4());

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        prepareSendMessagesRequest({ id, messages, body, trigger, messageId }) {
          const messagesToSend = body?.temporaryChat ? messages : [messages.at(-1)];
          return { body: { id, messages: messagesToSend, trigger, messageId, ...body } };
        },
      }),
    []
  );

  const { messages, setMessages, sendMessage, status, stop, regenerate, clearError } =
    useChat<CustomUIMessage>({
      transport,
      id,
      generateId: () => nextMessageId.current,
      messages: persistedMessages,
      onFinish: async ({ message }: { message: CustomUIMessage }) => {
        persistingIds.current.add(message.id);
        try {
          await addMessage.mutateAsync({ message });
        } finally {
          persistingIds.current.delete(message.id);
        }
      },
      onError: (error) => {
        const fallback = "Something went wrong. Please try again.";
        toast.error(error?.message?.trim() || fallback);
      },
    });

  useEffect(() => {
    if (status === "error") {
      clearError();
    }
  }, [status, clearError]);

  const stopRef = useRef(stop);
  stopRef.current = stop;
  const regenerateRef = useRef(regenerate);
  regenerateRef.current = regenerate;
  const sendMessageRef = useRef(sendMessage);
  sendMessageRef.current = sendMessage;
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const persistedMessagesRef = useRef(persistedMessages);
  persistedMessagesRef.current = persistedMessages;
  const setMessagesRef = useRef(setMessages);
  setMessagesRef.current = setMessages;

  const ensureChatHasMessageId = useCallback((messageId: string) => {
    const chatMessages = messagesRef.current;
    if (chatMessages.some((m) => m.id === messageId)) {
      return true;
    }

    const persisted = persistedMessagesRef.current;
    if (persisted.some((m) => m.id === messageId)) {
      setMessagesRef.current(persisted);
      return true;
    }

    return false;
  }, []);

  // Keeps `useChat` internal state in sync with the persisted cache in two directions:
  // 1. Persisted messages missing from useChat (e.g. async IndexedDB rehydration) → re-seed.
  // 2. useChat has messages not in the persisted cache (e.g. partial message from a failed
  //    stream where onFinish never fired) → drop them to prevent stuck messages at the bottom.
  useEffect(() => {
    if (status !== "ready") return;
    if (persistedMessages.length === 0) return;

    const persistedIds = new Set(persistedMessages.map((m) => m.id));
    const chatIds = new Set(messages.map((m) => m.id));

    const missingPersisted = persistedMessages.some((m) => !chatIds.has(m.id));
    const hasOrphanedMessages = messages.some(
      (m) => !persistedIds.has(m.id) && !persistingIds.current.has(m.id)
    );

    if (!missingPersisted && !hasOrphanedMessages) return;

    setMessages(persistedMessages);
  }, [messages, persistedMessages, setMessages, status]);

  const handleStop = useCallback(() => {
    void stopRef.current();
  }, []);

  const handleRegenerateMessage = useCallback(
    async (messageId: string) => {
      if (!ensureChatHasMessageId(messageId)) {
        return;
      }

      const rollback = trimPersistedMessages(messageId);

      try {
        await regenerateRef.current({
          messageId,
          body: {
            id,
            model: model.id,
            temporaryChat: false,
            browse: browseRef.current,
            reasoningEffort: reasoningEffortRef.current,
            ...(conversationProjectId && { projectId: conversationProjectId }),
          },
        });
      } catch {
        rollback();
        // Regeneration failed - user can retry
      }
    },
    [
      ensureChatHasMessageId,
      id,
      model.id,
      browseRef,
      reasoningEffortRef,
      trimPersistedMessages,
      conversationProjectId,
    ]
  );

  const handleEditMessage = useCallback(
    async (messageId: string, newContent: string) => {
      if (!ensureChatHasMessageId(messageId)) {
        return;
      }

      const rollback = trimPersistedMessages(messageId, newContent);
      setMessagesRef.current(
        filterMessagesUpToAnchor(messagesRef.current, messageId, newContent)
      );

      try {
        await regenerateRef.current({
          messageId,
          body: {
            id,
            model: model.id,
            temporaryChat: false,
            browse: browseRef.current,
            reasoningEffort: reasoningEffortRef.current,
            newContent,
            ...(conversationProjectId && { projectId: conversationProjectId }),
          },
        });
      } catch {
        rollback();
        // Editing failed - user can retry
      }
    },
    [
      ensureChatHasMessageId,
      id,
      model.id,
      browseRef,
      reasoningEffortRef,
      trimPersistedMessages,
      conversationProjectId,
    ]
  );

  const handleSubmit = useCallback(
    async (message: PromptInputMessage, modelIdOverride?: string) => {
      const hasText = Boolean(message.text);
      const hasAttachments = Boolean(message.files?.length);

      if (!(hasText || hasAttachments)) {
        return;
      }

      if (deepResearchRef.current && hasText) {
        setDeepResearch(false);
        const userMessageId = nextMessageId.current;
        const queryText = message.text || "";
        const userMessage: CustomUIMessage = {
          id: userMessageId,
          role: "user",
          parts: [{ type: "text" as const, text: queryText }],
          metadata: { content: queryText, createdAt: new Date() },
        };

        await addMessage.mutateAsync({ message: userMessage });

        try {
          await startDeepResearch({
            conversationId: id,
            query: queryText,
            userMessageId,
          });
          await Promise.all([
            queryClient.invalidateQueries(trpc.messages.queryFilter({ id })),
            queryClient.invalidateQueries(trpc.conversation.queryFilter({ id })),
            queryClient.invalidateQueries(
              trpc.infiniteConversations.infiniteQueryFilter()
            ),
          ]);
        } catch (err) {
          console.error("startDeepResearch failed", err);
          toast.error("Could not start deep research. Please try again.");
          // Server didn't persist anything; refetching restores truth and removes the optimistic user message.
          await queryClient.invalidateQueries(trpc.messages.queryFilter({ id }));
        }

        nextMessageId.current = uuidv4();
        return;
      }

      const messageId = nextMessageId.current;
      const newMessage: CustomUIMessage = {
        id: messageId,
        role: "user",
        parts: [
          ...(hasText
            ? [
                {
                  type: "text" as const,
                  text: message.text || "",
                },
              ]
            : []),
          ...(hasAttachments ? message.files : []),
        ],
        metadata: {
          content: message.text,
          createdAt: new Date(),
        },
      };

      const body = {
        id,
        model: modelIdOverride ?? model.id,
        temporaryChat: false,
        browse: browseRef.current,
        reasoningEffort: reasoningEffortRef.current,
        ...(conversationProjectId && { projectId: conversationProjectId }),
      };

      // Show the message instantly with its local preview (addMessage is an
      // optimistic cache-only write that renders via the persisted list).
      await addMessage.mutateAsync({ message: newMessage });

      // Advance the id immediately so the input can be cleared and the next
      // message composed right away, even while this upload runs in the
      // background; the send below pins the captured `messageId` explicitly.
      nextMessageId.current = uuidv4();

      const send = (files?: typeof message.files) => {
        // Send a full parts-based UIMessage (not the { text, files } shorthand):
        // the shorthand makes useChat generate a fresh id, which would mismatch
        // the optimistic cache write above and break dedup/sync. Passing the
        // message verbatim preserves our pinned `messageId`.
        const parts = files
          ? [
              ...(hasText ? [{ type: "text" as const, text: message.text || "" }] : []),
              ...files,
            ]
          : newMessage.parts;
        void sendMessageRef.current({ ...newMessage, parts }, { body });
      };

      if (!hasAttachments) {
        send();
        return;
      }

      // Attachments: clear the input now and run the upload in the background.
      // The message preview shows the upload spinner (and a retry affordance on
      // failure) via the upload store; we send to the API once keys are ready.
      const uploadStore = useUploadStore.getState();
      const filesToUpload = message.files;
      const runUploadAndSend = () => {
        uploadStore.start(messageId, runUploadAndSend);
        void (async () => {
          try {
            const uploaded = await uploadFileParts(id, filesToUpload);
            uploadStore.clear(messageId);
            send(uploaded);
          } catch (err) {
            console.error("uploadFileParts failed", err);
            toast.error(
              err instanceof Error && err.message
                ? err.message
                : "Could not upload your file(s). Please try again."
            );
            uploadStore.fail(messageId);
          }
        })();
      };
      runUploadAndSend();
    },
    [
      id,
      model.id,
      addMessage,
      browseRef,
      reasoningEffortRef,
      deepResearchRef,
      setDeepResearch,
      queryClient,
      trpc,
      conversationProjectId,
    ]
  );

  useEffect(() => {
    const modelToUse = conversationData.data?.model || contextInitialModel;
    const canResolveModel = providers.length > 0;
    if (modelToUse && canResolveModel) {
      setModel(modelToUse);
      setContextInitialModel(null);
    }
  }, [
    conversationData.data?.model,
    contextInitialModel,
    providers.length,
    setModel,
    setContextInitialModel,
  ]);

  useEffect(() => {
    const sendInitial = async () => {
      const modelId = contextInitialModel ?? model.id;
      if (initialMessage && messages.length === 0 && !hasSentInitial.current && modelId) {
        hasSentInitial.current = true;
        try {
          await createConversationOptimistic.mutateAsync({
            id,
            title: "New Chat",
            model: modelId,
            lastMessageAt: new Date(),
            branchedFrom: null,
            projectId: initialProjectId ?? null,
          });
          await handleSubmit({ text: initialMessage, files: initialFiles }, modelId);
          setInitialMessage(null);
          setInitialFiles([]);
          setInitialProjectId(null);
          setAreFilesUploading(false);
        } catch {
          hasSentInitial.current = false;
        }
      }
    };
    void sendInitial();
  }, [
    initialMessage,
    messages.length,
    handleSubmit,
    createConversationOptimistic,
    setInitialMessage,
    setInitialFiles,
    setInitialProjectId,
    setAreFilesUploading,
    initialFiles,
    initialProjectId,
    contextInitialModel,
    model.id,
    id,
  ]);

  const persistedMessageIds = useMemo(
    () => new Set(persistedMessages.map((m) => m.id)),
    [persistedMessages]
  );

  const streamingMessages = useMemo(() => {
    return messages.filter((msg) => !persistedMessageIds.has(msg.id));
  }, [messages, persistedMessageIds]);
  const hasNoMessages = persistedMessages.length === 0 && streamingMessages.length === 0;

  const activeStreamingAssistantId = useMemo(() => {
    if (status !== "streaming" && status !== "submitted") {
      return null;
    }

    const last = messages.at(-1);

    return last?.role === "assistant" ? last.id : null;
  }, [messages, status]);

  const isAwaitingFirstChunk = status === "submitted" && messages.at(-1)?.role === "user";

  const loadOlderMessages = useCallback(() => {
    if (!hasMorePersistedMessages || isLoadingOlderMessages) {
      return;
    }

    setPersistedWindowLimit((currentLimit) => currentLimit + MESSAGE_WINDOW_SIZE);
  }, [hasMorePersistedMessages, isLoadingOlderMessages]);

  const existingMessagesList = useMemo(
    () =>
      persistedMessages.map((message) => (
        <MessageItem
          key={message.id}
          conversationId={id}
          message={message}
          isStreaming={false}
          onRegenerate={handleRegenerateMessage}
          onEdit={handleEditMessage}
        />
      )),
    [id, persistedMessages, handleRegenerateMessage, handleEditMessage]
  );

  const streamingMessagesList = useMemo(
    () =>
      streamingMessages.map((message) => (
        <MessageItem
          key={message.id}
          conversationId={id}
          message={message}
          isStreaming={message.id === activeStreamingAssistantId}
          onRegenerate={handleRegenerateMessage}
          onEdit={handleEditMessage}
        />
      )),
    [
      id,
      streamingMessages,
      activeStreamingAssistantId,
      handleRegenerateMessage,
      handleEditMessage,
    ]
  );

  useEffect(() => {
    if (
      !initialMessage &&
      !hasSentInitial.current &&
      conversationData.data === null &&
      !conversationData.isFetching
    ) {
      router.replace("/chat");
    }
  }, [initialMessage, conversationData.data, conversationData.isFetching, router]);

  useEffect(() => {
    setStatus(status);
  }, [status, setStatus]);

  // Clear any in-flight upload entries when navigating away so the user
  // doesn't see a stuck spinner if they return to this conversation.
  useEffect(() => {
    return () => {
      const { uploads, clear } = useUploadStore.getState();
      for (const messageId of Object.keys(uploads)) {
        clear(messageId);
      }
    };
  }, []);

  const hasPendingResearch = useMemo(
    () =>
      persistedMessages.some(
        (m) => m.role === "assistant" && m.metadata?.status === "pending"
      ),
    [persistedMessages]
  );

  useEffect(() => {
    setHasPendingResearch(hasPendingResearch);
    if (hasPendingResearch) {
      setDeepResearch(false);
    }
    return () => setHasPendingResearch(false);
  }, [hasPendingResearch, setHasPendingResearch, setDeepResearch]);

  const handleCancelResearch = useCallback(async () => {
    const pending = persistedMessagesRef.current.find(
      (m) => m.role === "assistant" && m.metadata?.status === "pending"
    );
    if (!pending) return;
    try {
      await cancelDeepResearch(pending.id);
    } catch (err) {
      console.error("cancelDeepResearch failed", err);
      toast.error("Could not cancel research. Please try again.");
    }
    await queryClient.invalidateQueries(trpc.messages.queryFilter({ id }));
  }, [id, queryClient, trpc]);

  useEffect(() => {
    setHandlers({
      onSubmit: handleSubmit,
      onStop: handleStop,
      onCancelResearch: handleCancelResearch,
      onModelChange: (_, modelId) => {
        const previousModel = model.id;
        updateModel.mutateAsync({ conversationId: id, model: modelId }).catch(() => {
          setModel(previousModel);
        });
      },
    });
  }, [
    handleSubmit,
    handleStop,
    handleCancelResearch,
    updateModel,
    id,
    setHandlers,
    model.id,
    setModel,
  ]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Conversation>
        <div
          className={cn(
            "absolute top-0 left-1/2 h-2 w-full -translate-x-1/2 bg-linear-to-b from-background to-transparent",
            layout === "compact" ? "max-w-2xl" : "max-w-5xl"
          )}
        />
        <ConversationContent
          className="min-h-full p-0"
          scrollClassName={cn(CHAT_SCROLLER_CLASS, "overflow-y-auto")}
        >
          {/* A chat opens at its latest message, so its placeholder sits at the bottom too. */}
          <ChatLayoutWrapper
            className={cn(
              "p-4 md:p-8",
              hasNoMessages && showMessagesSkeleton && "mt-auto"
            )}
          >
            {persistedMessages.length > 0 && hasMorePersistedMessages ? (
              <div className="mb-4 flex justify-center">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={loadOlderMessages}
                  disabled={isLoadingOlderMessages}
                >
                  {isLoadingOlderMessages
                    ? "Loading older messages..."
                    : "Load older messages"}
                </Button>
              </div>
            ) : null}
            {hasNoMessages
              ? showMessagesSkeleton && <ChatMessagesSkeleton />
              : // One array, so a finished message keeps its node when it moves from
                // the streaming part to the persisted part.
                [
                  ...existingMessagesList,
                  ...streamingMessagesList,
                  isAwaitingFirstChunk && (
                    <MessageItem
                      key={PENDING_ASSISTANT.id}
                      conversationId={id}
                      message={PENDING_ASSISTANT}
                      isStreaming
                    />
                  ),
                ]}
          </ChatLayoutWrapper>
        </ConversationContent>
        <ConversationScrollButton />
        <div
          className={cn(
            "absolute bottom-0 left-1/2 h-2 w-full -translate-x-1/2 bg-linear-to-t from-background to-transparent",
            layout === "compact" ? "max-w-164 md:max-w-160" : "max-w-244 md:max-w-240"
          )}
        />
      </Conversation>
    </div>
  );
}
