import { and, eq, inArray, notInArray, sql } from "drizzle-orm";
import { db } from "@/lib/core/db";
import { type Document, documents, type NewDocument, projects } from "@/lib/core/db/schema";
import { AbstractBaseRepository } from "./base.repository";

export class DocumentRepository extends AbstractBaseRepository<Document, NewDocument> {
  protected getTable() {
    return documents;
  }
  protected getIdColumn() {
    return documents.id;
  }

  async findByProjectAndPath(projectId: number, filePath: string) {
    const [result] = await db
      .select()
      .from(documents)
      .where(and(eq(documents.projectId, projectId), eq(documents.filePath, filePath)))
      .limit(1);
    return result ?? null;
  }

  async upsertDocument(data: NewDocument): Promise<Document> {
    const [result] = await db
      .insert(documents)
      .values(data)
      .onConflictDoUpdate({
        target: [documents.projectId, documents.filePath],
        set: {
          content: data.content,
          embedding: data.embedding,
          language: data.language,
          fileSize: data.fileSize,
          checksum: data.checksum,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result;
  }

  async findSimilar(embedding: number[], projectIds: number[], limit = 10) {
    const embeddingStr = `[${embedding.join(",")}]`;

    const results = await db
      .select({
        id: documents.id,
        projectId: documents.projectId,
        projectName: projects.name,
        filePath: documents.filePath,
        content: documents.content,
        language: documents.language,
        similarity: sql<number>`1 - (${documents.embedding} <=> ${embeddingStr}::vector)`.as(
          "similarity",
        ),
      })
      .from(documents)
      .innerJoin(projects, eq(documents.projectId, projects.id))
      .where(projectIds.length > 0 ? inArray(documents.projectId, projectIds) : undefined)
      .orderBy(sql`${documents.embedding} <=> ${embeddingStr}::vector`)
      .limit(limit);

    return results;
  }

  async deleteStaleDocuments(projectId: number, currentFilePaths: string[]) {
    if (currentFilePaths.length === 0) {
      await db.delete(documents).where(eq(documents.projectId, projectId));
      return;
    }
    await db
      .delete(documents)
      .where(
        and(eq(documents.projectId, projectId), notInArray(documents.filePath, currentFilePaths)),
      );
  }

  async findByProject(projectId: number): Promise<Document[]> {
    return (await db
      .select()
      .from(documents)
      .where(eq(documents.projectId, projectId))) as Document[];
  }
}

export const documentRepository = new DocumentRepository();
