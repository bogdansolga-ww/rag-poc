import { openai } from "@ai-sdk/openai";
import { streamText } from "ai";
import { retrieveContext } from "@/lib/ai/retrieval";
import { loadPrompt } from "@/lib/config/prompts";
import { AI_MODELS } from "@/lib/core/constants";

interface Message {
  role: string;
  parts?: { text?: string }[];
  content?: string;
}

export function extractUserQuery(messages: Message[]): string | null {
  const lastUserMessage = messages.findLast((m) => m.role === "user");
  if (!lastUserMessage) return null;

  const query = lastUserMessage.parts?.[0]?.text || lastUserMessage.content || "";
  return query || null;
}

export async function buildChatStream(messages: Message[], projectIds: number[]) {
  const userQuery = extractUserQuery(messages);
  if (!userQuery) throw new Error("No user query found");

  const { context, sources } = await retrieveContext(userQuery, projectIds ?? []);

  const systemPrompt = loadPrompt("chat-system", { context });

  const transformedMessages = messages.map((msg) => ({
    role: msg.role as "user" | "assistant" | "system",
    content: msg.parts?.[0]?.text || msg.content || "",
  }));

  const result = streamText({
    model: openai(process.env.USED_LLM || AI_MODELS.CHAT),
    system: systemPrompt,
    messages: transformedMessages,
  });

  return { result, sources };
}
