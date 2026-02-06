import { openai } from "@ai-sdk/openai";
import { embed } from "ai";

export async function embedQuery(query: string): Promise<number[]> {
  const { embedding } = await embed({
    model: openai.embedding("text-embedding-3-small"),
    value: query,
  });
  return embedding;
}
