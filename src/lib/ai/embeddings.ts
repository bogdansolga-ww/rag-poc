import { openai } from "@ai-sdk/openai";
import { embedMany } from "ai";
import { AI_MODELS } from "@/lib/core/constants";
import { logger } from "@/lib/core/utils/logger";

export async function embedQuery(query: string): Promise<number[]> {
  logger.debug(`[embedQuery] Query: ${query}`);

  // Use embedMany with single value to avoid embed() API issues
  const { embeddings } = await embedMany({
    model: openai.embedding(AI_MODELS.EMBEDDING),
    values: [query],
  });

  logger.debug(`[embedQuery] Embeddings generated: ${embeddings.length}`);
  return embeddings[0];
}
