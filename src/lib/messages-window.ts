// Shared by the server prefetch, usePrefetchConversation and useMessages so all of
// them land on the same React Query cache key.
export const MESSAGES_DEFAULT_PAGE = 1;
export const MESSAGES_DEFAULT_LIMIT = 16;

// Marks the chat's scroll element so a server-rendered page can be scrolled to the
// latest message before React hydrates.
export const CHAT_SCROLLER_CLASS = "chat-scroller";
