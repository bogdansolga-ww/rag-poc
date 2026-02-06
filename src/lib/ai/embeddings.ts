import { openai } from "@ai-sdk/openai";
import { embedMany } from "ai";

export async function embedQuery(query: string): Promise<number[]> {
  console.log("[embedQuery] Query:", query);
  console.log("[embedQuery] API Key exists:", !!process.env.OPENAI_API_KEY);
  console.log("[embedQuery] API Key prefix:", process.env.OPENAI_API_KEY?.substring(0, 10));

  // Use embedMany with single value to avoid embed() API issues
  const { embeddings } = await embedMany({
    model: openai.embedding("text-embedding-3-small", {
      apiKey: process.env.OPENAI_API_KEY,
    }),
    values: [query],
  });

  console.log("[embedQuery] Embeddings generated:", embeddings.length);
  return embeddings[0];
}
