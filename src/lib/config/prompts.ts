import { readFileSync } from "node:fs";
import { join } from "node:path";

const promptCache = new Map<string, string>();
const promptsDir = join(process.cwd(), "src/lib/config/prompts");

function getTemplate(name: string): string {
  const cached = promptCache.get(name);
  if (cached) return cached;

  const content = readFileSync(join(promptsDir, `${name}.md`), "utf-8");
  promptCache.set(name, content);
  return content;
}

export function loadPrompt(name: string, vars: Record<string, string>): string {
  let template = getTemplate(name);
  for (const [key, value] of Object.entries(vars)) {
    template = template.replaceAll(`{{${key}}}`, value);
  }
  return template;
}
