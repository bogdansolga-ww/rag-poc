import * as fs from "node:fs";
import * as path from "node:path";
import * as crypto from "node:crypto";

import { openai } from "@ai-sdk/openai";
import { embedMany } from "ai";

import { pool } from "@/lib/core/db";
import { logger } from "@/lib/core/utils/logger";
import { projectRepository } from "@/lib/repositories/project.repository";
import { documentRepository } from "@/lib/repositories/document.repository";
import type { NewDocument } from "@/lib/core/db/schema";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const EXCLUDED_DIRS = new Set([
  "node_modules",
  ".git",
  "dist",
  ".next",
  "build",
  ".turbo",
  "coverage",
]);

const DEFAULT_EXTENSIONS = ["ts", "tsx", "js", "jsx", "css", "json", "md"];

const EMBEDDING_BATCH_SIZE = 50;

const EXTENSION_LANGUAGE_MAP: Record<string, string> = {
  ".ts": "typescript",
  ".tsx": "tsx",
  ".js": "javascript",
  ".jsx": "jsx",
  ".css": "css",
  ".json": "json",
  ".md": "markdown",
};

// ---------------------------------------------------------------------------
// CLI argument parsing
// ---------------------------------------------------------------------------

function parseArgs(): { projectPath: string; projectName: string; extensions: string[] } {
  const args = process.argv.slice(2);
  let projectPath: string | undefined;
  let projectName: string | undefined;
  let extensions: string[] = DEFAULT_EXTENSIONS;

  for (let i = 0; i < args.length; i++) {
    switch (args[i]) {
      case "--path":
        projectPath = args[++i];
        break;
      case "--name":
        projectName = args[++i];
        break;
      case "--extensions":
        extensions = args[++i]?.split(",").map((e) => e.trim()) ?? DEFAULT_EXTENSIONS;
        break;
    }
  }

  if (!projectPath || !projectName) {
    console.error(
      "Usage: bun scripts/ingest.ts --path <absolute-path> --name <project-name> [--extensions ts,tsx,js]",
    );
    process.exit(1);
  }

  return { projectPath, projectName, extensions };
}

// ---------------------------------------------------------------------------
// File helpers
// ---------------------------------------------------------------------------

function collectFiles(dir: string, extensions: Set<string>, basePath: string): string[] {
  const results: string[] = [];

  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (EXCLUDED_DIRS.has(entry.name)) continue;
      results.push(...collectFiles(path.join(dir, entry.name), extensions, basePath));
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).slice(1); // remove leading dot
      if (extensions.has(ext)) {
        results.push(path.relative(basePath, path.join(dir, entry.name)));
      }
    }
  }

  return results;
}

function computeChecksum(content: string): string {
  return crypto.createHash("sha256").update(content, "utf-8").digest("hex");
}

function detectLanguage(filePath: string): string {
  const ext = path.extname(filePath);
  return EXTENSION_LANGUAGE_MAP[ext] ?? ext.slice(1);
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const { projectPath, projectName, extensions } = parseArgs();

  logger.info(`Starting ingestion for project "${projectName}" at ${projectPath}`);

  // 1. Upsert project
  const project = await projectRepository.upsert({
    name: projectName,
    basePath: projectPath,
    fileExtensions: extensions,
  });

  logger.info(`Project upserted: id=${project.id}`);

  // 2. Collect files
  const extensionSet = new Set(extensions);
  const filePaths = collectFiles(projectPath, extensionSet, projectPath);
  logger.info(`Found ${filePaths.length} files matching extensions: ${extensions.join(", ")}`);

  // 3. Read files and compute checksums
  const fileDataMap = new Map<string, { content: string; checksum: string; fileSize: number }>();

  for (const relPath of filePaths) {
    const absPath = path.join(projectPath, relPath);
    const content = fs.readFileSync(absPath, "utf-8");
    const checksum = computeChecksum(content);
    fileDataMap.set(relPath, { content, checksum, fileSize: Buffer.byteLength(content, "utf-8") });
  }

  // 4. Load existing documents and build checksum map
  const existingDocs = await documentRepository.findByProject(project.id);
  const existingChecksumMap = new Map<string, string>();

  for (const doc of existingDocs) {
    existingChecksumMap.set(doc.filePath, doc.checksum);
  }

  // 5. Determine changed / new / unchanged files
  const changedFiles: string[] = [];
  let unchangedCount = 0;

  for (const [relPath, data] of fileDataMap) {
    const existingChecksum = existingChecksumMap.get(relPath);
    if (existingChecksum === data.checksum) {
      unchangedCount++;
    } else {
      changedFiles.push(relPath);
    }
  }

  // Track added vs updated
  const addedCount = changedFiles.filter((f) => !existingChecksumMap.has(f)).length;
  const updatedCount = changedFiles.length - addedCount;

  logger.info(
    `Changes detected: ${addedCount} new, ${updatedCount} updated, ${unchangedCount} unchanged`,
  );

  // 6. Generate embeddings and upsert changed files in batches
  if (changedFiles.length > 0) {
    for (let i = 0; i < changedFiles.length; i += EMBEDDING_BATCH_SIZE) {
      const batch = changedFiles.slice(i, i + EMBEDDING_BATCH_SIZE);
      const batchContents = batch.map((f) => fileDataMap.get(f)!.content);

      logger.info(
        `Generating embeddings for batch ${Math.floor(i / EMBEDDING_BATCH_SIZE) + 1}/${Math.ceil(changedFiles.length / EMBEDDING_BATCH_SIZE)} (${batch.length} files)`,
      );

      const { embeddings } = await embedMany({
        model: openai.embedding("text-embedding-3-small", {
          apiKey: process.env.OPENAI_API_KEY,
        }),
        values: batchContents,
      });

      for (let j = 0; j < batch.length; j++) {
        const relPath = batch[j];
        const data = fileDataMap.get(relPath)!;

        const newDoc: NewDocument = {
          projectId: project.id,
          filePath: relPath,
          content: data.content,
          embedding: embeddings[j],
          language: detectLanguage(relPath),
          fileSize: data.fileSize,
          checksum: data.checksum,
        };

        await documentRepository.upsertDocument(newDoc);
      }
    }
  }

  // 7. Delete stale documents (files that are no longer on disk)
  await documentRepository.deleteStaleDocuments(project.id, filePaths);

  // Calculate deleted count
  const staleFiles = existingDocs.filter((doc) => !fileDataMap.has(doc.filePath));
  const deletedCount = staleFiles.length;

  // 8. Print summary
  logger.info(
    `Added: ${addedCount} | Updated: ${updatedCount} | Unchanged: ${unchangedCount} | Deleted: ${deletedCount}`,
  );
}

main()
  .then(async () => {
    await pool.end();
    process.exit(0);
  })
  .catch(async (error) => {
    logger.error("Ingestion failed:", error);
    await pool.end();
    process.exit(1);
  });
