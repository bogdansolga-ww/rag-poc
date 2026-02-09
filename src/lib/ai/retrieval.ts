import { documentRepository } from "@/lib/repositories/document.repository";
import { embedQuery } from "./embeddings";

export interface RetrievalSource {
  project: string;
  filePath: string;
  similarity: number;
}

export interface RetrievalResult {
  context: string;
  sources: RetrievalSource[];
}

export async function retrieveContext(
  query: string,
  projectIds: number[],
  limit = 10,
): Promise<RetrievalResult> {
  const embedding = await embedQuery(query);
  const results = await documentRepository.findSimilar(embedding, projectIds, limit);

  const sources: RetrievalSource[] = results.map((r) => ({
    project: r.projectName,
    filePath: r.filePath,
    similarity: r.similarity,
  }));

  const context = results
    .map((r) => `--- ${r.projectName}: ${r.filePath} ---\n${r.content}`)
    .join("\n\n");

  return { context, sources };
}
