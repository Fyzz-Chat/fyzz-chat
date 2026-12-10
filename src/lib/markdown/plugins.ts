import { useEffect, useState } from "react";
import type { CodeHighlighterPlugin, MathPlugin } from "streamdown";

type CodePlugin = CodeHighlighterPlugin;

let codePlugin: CodePlugin | null = null;
let codePluginLoading: Promise<CodePlugin> | null = null;

function loadCodePlugin(): Promise<CodePlugin> {
  codePluginLoading ??= import("@streamdown/code").then((module) => {
    codePlugin = module.code;
    return module.code;
  });
  return codePluginLoading;
}

export const lazyCode: CodePlugin = {
  name: "shiki",
  type: "code-highlighter",
  getThemes: () => ["github-light", "github-dark"],
  getSupportedLanguages: () => codePlugin?.getSupportedLanguages() ?? [],
  supportsLanguage: (language) => codePlugin?.supportsLanguage(language) ?? true,
  highlight(options, callback) {
    if (codePlugin) return codePlugin.highlight(options, callback);
    loadCodePlugin().then((plugin) => {
      const result = plugin.highlight(options, callback);
      if (result) callback?.(result);
    });
    return null;
  },
};

let mathPlugin: MathPlugin | null = null;
let mathPluginLoading: Promise<MathPlugin> | null = null;

function loadMathPlugin(): Promise<MathPlugin> {
  mathPluginLoading ??= import("./math-plugin").then((module) => {
    mathPlugin = module.math;
    return module.math;
  });
  return mathPluginLoading;
}

export function hasMath(markdown: unknown): boolean {
  return typeof markdown === "string" && markdown.includes("$$");
}

export function useMathPlugin(markdown: unknown): MathPlugin | undefined {
  const needed = hasMath(markdown);
  const [plugin, setPlugin] = useState(mathPlugin);

  useEffect(() => {
    if (needed && !plugin) loadMathPlugin().then(setPlugin);
  }, [needed, plugin]);

  return needed ? (plugin ?? undefined) : undefined;
}
