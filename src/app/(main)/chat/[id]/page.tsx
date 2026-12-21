import { headers } from "next/headers";
import { Suspense } from "react";
import ChatMessageList from "@/components/chat/message-list";
import {
  CHAT_SCROLLER_CLASS,
  MESSAGES_DEFAULT_LIMIT,
  MESSAGES_DEFAULT_PAGE,
} from "@/lib/messages-window";
import { getQueryClient, HydrateClient, trpc } from "@/lib/trpc/server";

// Runs when the streamed messages arrive. React swaps them in from a hidden node, so
// retry each frame until the visible scroller holds messages. Then keep the latest
// message in view every frame while the page settles (something resets the scroll
// position before hydration), until the user interacts or 2 s pass; after hydration
// the stick-to-bottom logic holds it there.
const SCROLL_TO_LATEST = `(function f(n){var s=Array.prototype.find.call(document.querySelectorAll(".${CHAT_SCROLLER_CLASS}"),function(e){return e.getClientRects().length&&e.querySelector(".is-user,.is-assistant")});if(!s){if(n<60)requestAnimationFrame(function(){f(n+1)});return}var on=true,t=performance.now();["wheel","touchstart","pointerdown","keydown"].forEach(function(e){addEventListener(e,function(){on=false},{once:true,capture:true})});(function pin(){if(!on||performance.now()-t>2000)return;s=Array.prototype.find.call(document.querySelectorAll(".${CHAT_SCROLLER_CLASS}"),function(e){return e.getClientRects().length&&e.querySelector(".is-user,.is-assistant")})||s;s.scrollTop=s.scrollHeight;requestAnimationFrame(pin)})()})(0);`;

type Props = Readonly<{
  params: Promise<{ id: string }>;
}>;

export default async function ChatIdPage({ params }: Props) {
  const { id } = await params;

  // Client navigations and link prefetches read messages from the client cache;
  // only a full page load has no cache to read from.
  if (await isClientNavigation()) {
    return <ChatMessageList id={id} />;
  }

  return (
    <Suspense fallback={<ChatMessageList id={id} />}>
      <ChatWithServerMessages id={id} />
    </Suspense>
  );
}

// Next deletes its own RSC headers before the page sees them, so this reads the
// browser's: a full page load is a "document" fetch. Anything else, a missing header
// included, is treated as a router request: a server swap there remounts the chat
// and drops a running stream.
async function isClientNavigation() {
  return (await headers()).get("sec-fetch-dest") !== "document";
}

async function ChatWithServerMessages({ id }: Readonly<{ id: string }>) {
  const queryClient = getQueryClient();
  await Promise.all([
    queryClient.prefetchQuery(trpc.conversation.queryOptions({ id })),
    queryClient.prefetchQuery(
      trpc.messages.queryOptions({
        id,
        page: MESSAGES_DEFAULT_PAGE,
        limit: MESSAGES_DEFAULT_LIMIT,
      })
    ),
  ]);

  return (
    <>
      <HydrateClient>
        <ChatMessageList id={id} />
      </HydrateClient>
      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: a constant script, no user input */}
      <script dangerouslySetInnerHTML={{ __html: SCROLL_TO_LATEST }} />
    </>
  );
}
