import { useEffect, useState } from "react";
import type { CodeHighlighterPlugin, MathPlugin } from "streamdown";
import { cachedLoader } from "@/lib/utils/cached-loader";

type CodePlugin = CodeHighlighterPlugin;

function reportLoadFailure(what: string) {
  return (error: unknown) => console.error(`Failed to load ${what}:`, error);
}

const codePlugin = cachedLoader<CodePlugin>(() =>
  import("@streamdown/code").then((module) => module.code)
);

export const lazyCode: CodePlugin = {
  name: "shiki",
  type: "code-highlighter",
  getThemes: () => ["github-light", "github-dark"],
  getSupportedLanguages: () => codePlugin.get()?.getSupportedLanguages() ?? [],
  supportsLanguage: (language) => codePlugin.get()?.supportsLanguage(language) ?? true,
  highlight(options, callback) {
    const loaded = codePlugin.get();
    if (loaded) return loaded.highlight(options, callback);
    codePlugin
      .load()
      .then((plugin) => {
        const result = plugin.highlight(options, callback);
        if (result) callback?.(result);
      })
      .catch(reportLoadFailure("code highlighting"));
    return null;
  },
};

const mathPlugin = cachedLoader<MathPlugin>(() =>
  import("./math-plugin").then((module) => module.math)
);

export function hasMath(markdown: unknown): boolean {
  return typeof markdown === "string" && markdown.includes("$$");
}

export function useMathPlugin(markdown: unknown): MathPlugin | undefined {
  const needed = hasMath(markdown);
  const [plugin, setPlugin] = useState(mathPlugin.get);

  useEffect(() => {
    if (needed && !plugin)
      mathPlugin.load().then(setPlugin).catch(reportLoadFailure("math rendering"));
  }, [needed, plugin]);

  return needed ? (plugin ?? undefined) : undefined;
}
