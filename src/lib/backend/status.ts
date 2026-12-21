import type { Status } from "@/types/status";

// 2026-12-21: status pages answered in 0.3-4 s uncached and held up every chat load batched with them
const STATUS_TTL_MS = 60_000;
// 2026-12-21: a hung status page must not keep the request open
const STATUS_PAGE_TIMEOUT_MS = 3_000;

type StatusOptions = Readonly<{ timeoutMs?: number }>;

let cached: { checkedAt: number; result: Promise<Status> } | null = null;

export function resetStatusCache() {
  cached = null;
}

export function status(options: StatusOptions = {}): Promise<Status> {
  if (cached && Date.now() - cached.checkedAt < STATUS_TTL_MS) {
    return cached.result;
  }

  const result = checkStatusPages(options.timeoutMs ?? STATUS_PAGE_TIMEOUT_MS);
  cached = { checkedAt: Date.now(), result };
  result.catch(resetStatusCache);

  return result;
}

async function checkStatusPages(timeoutMs: number): Promise<Status> {
  const signal = AbortSignal.timeout(timeoutMs);
  const [openai, anthropic, perplexity, fireworks] = await Promise.all([
    isOpenAIHealthy(signal),
    isAnthropicHealthy(signal),
    isPerplexityHealthy(signal),
    isFireworksHealthy(),
  ]);

  return {
    all: openai && anthropic && perplexity && fireworks,
    providers: {
      azure: openai,
      openai,
      anthropic,
      google: true,
      xai: true,
      llama: fireworks,
      deepseek: fireworks,
      qwen: fireworks,
      other: fireworks,
      perplexity,
    },
  };
}

async function isOpenAIHealthy(signal: AbortSignal) {
  const openai_api_components = new Set(["Chat Completions", "Responses", "Files"]);

  const response = await fetch("https://status.openai.com/api/v2/summary.json", {
    signal,
  });

  if (!response.ok) {
    return false;
  }

  const data = await response.json();
  const components: { name: string; status: string }[] = data.components || [];

  const apiComponents = components.filter((c) => openai_api_components.has(c.name));

  return apiComponents.every((c) => c.status === "operational");
}

async function isAnthropicHealthy(signal: AbortSignal) {
  const claude_api_components = new Set(["Claude API (api.anthropic.com)"]);

  const response = await fetch("https://status.claude.com/api/v2/summary.json", {
    signal,
  });

  if (!response.ok) {
    return false;
  }

  const data = await response.json();
  const components: { name: string; status: string }[] = data.components || [];

  const apiComponents = components.filter((c) => claude_api_components.has(c.name));

  return apiComponents.every((c) => c.status === "operational");
}

async function isPerplexityHealthy(signal: AbortSignal) {
  const perplexity_api_components = new Set(["API"]);

  const response = await fetch("https://status.perplexity.com/api/v2/summary.json", {
    signal,
  });

  if (!response.ok) {
    return false;
  }

  const data = await response.json();
  const components: { name: string; status: string }[] = data.components || [];

  const apiComponents = components.filter((c) => perplexity_api_components.has(c.name));

  return apiComponents.every((c) => c.status === "operational");
}

async function isFireworksHealthy() {
  return true;

  // const response = await fetch("https://status.fireworks.ai/index.json");

  // if (!response.ok) {
  //   return false;
  // }

  // const body = await response.json();

  // const status = body.data.attributes.aggregate_state;
  // const statusOk = status === "operational";

  // return statusOk;
}
