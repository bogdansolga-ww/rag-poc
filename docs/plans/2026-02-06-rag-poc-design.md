# RAG POC — Codebase Ingestion & Query

## Overview

Minimal RAG proof-of-concept for ingesting the source code of multiple projects and querying them via a chat interface. Built on patterns from finances-manager.

## Stack

- **Runtime:** Bun
- **Framework:** Next.js 16 (App Router, standalone output)
- **Database:** PostgreSQL + pgvector extension
- **ORM:** Drizzle ORM with `pg` connection pooling
- **AI:** Vercel AI SDK (`ai` + `@ai-sdk/openai`)
- **Embeddings:** OpenAI `text-embedding-3-small` (1536 dimensions)
- **LLM:** OpenAI (configurable model, default `gpt-4.1`)

## Architecture

```
Ingestion:  CLI script → Read files → Generate embeddings → Store in pgvector
Query:      Chat UI → Embed question → Vector search → Build context → Stream LLM response
```

## Database

### pgvector Setup

Migration runs `CREATE EXTENSION IF NOT EXISTS vector` and creates an IVFFlat index for cosine similarity.

### Schema

**projects**

| Column         | Type        | Notes                     |
|----------------|-------------|---------------------------|
| id             | serial      | PK                        |
| name           | text        | unique                    |
| basePath       | text        | original filesystem path  |
| fileExtensions | text[]      | tracked extensions        |
| createdAt      | timestamp   |                           |
| updatedAt      | timestamp   |                           |

**documents**

| Column    | Type         | Notes                              |
|-----------|--------------|------------------------------------|
| id        | serial       | PK                                 |
| projectId | integer      | FK → projects                      |
| filePath  | text         | relative to project root           |
| content   | text         | raw file content                   |
| embedding | vector(1536) | pgvector                           |
| language  | text         | ts, tsx, css, etc.                 |
| fileSize  | integer      | bytes                              |
| checksum  | text         | SHA-256, for change detection      |
| createdAt | timestamp    |                                    |
| updatedAt | timestamp    |                                    |

Unique constraint on `(projectId, filePath)`.

Index: `USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100)`.

### Repositories

- `ProjectRepository extends BaseRepository` — CRUD for projects
- `DocumentRepository extends BaseRepository` — CRUD + `findSimilar(embedding, projectIds, limit)` cosine similarity search

### Connection Pool (from finances-manager)

- Dev: 3 max connections (fixed)
- Prod: CPU cores × 2, capped at 20
- Min: 2, idle timeout: 30s, connection timeout: 10s

## Ingestion CLI

**Command:**

```bash
bun run ingest --path /path/to/project --name "project-name" --extensions ts,tsx,css,json
```

**Default extensions:** `ts, tsx, js, jsx, css, json, md`

**Excluded directories:** `node_modules, .git, dist, .next, build`

**Flow:**

1. Upsert project record by name
2. Glob files matching extensions (excluding ignored dirs)
3. For each file:
   - Read content, compute SHA-256 checksum
   - Skip if checksum matches existing record
   - Generate embedding via OpenAI (batched, ~50 files per batch)
   - Upsert document (on conflict `projectId + filePath` → update)
4. Delete documents whose filePaths no longer exist on disk
5. Print summary: added / updated / unchanged / deleted

**Location:** `scripts/ingest.ts`

## Chat Interface

### API Route: `app/api/chat/route.ts`

1. Receive user message + optional project filter
2. Embed question via `embed()` from `@ai-sdk/openai`
3. Query pgvector top-10 similar documents (cosine distance), filtered by selected projects
4. Build system prompt with retrieved file contents as context
5. Stream response via `streamText()` with conversation history

### UI: `app/page.tsx`

Single-page minimal chat:

- Project selector (multi-select checkboxes)
- Chat message list with streaming
- Source file references below each assistant message (path + similarity score)
- `useChat()` hook from `ai/react`

### System Prompt Template

```
You are a code assistant with access to the following source files.
Answer questions based on the code provided. Reference specific files and line numbers when relevant.
If the answer isn't in the provided context, say so.

--- {project}: {filePath} ---
{content}
...
```

## Bootstrap (from finances-manager)

`instrumentation.ts`:

1. Verify database connection (`SELECT 1`)
2. Exit with code 1 if unavailable

No auth, no i18n, no middleware.

## Project Structure

```
rag-poc/
├── scripts/
│   └── ingest.ts              # CLI ingestion script
├── src/
│   ├── app/
│   │   ├── layout.tsx         # Root layout
│   │   ├── page.tsx           # Chat UI
│   │   └── api/
│   │       └── chat/
│   │           └── route.ts   # Chat API with RAG retrieval
│   ├── lib/
│   │   ├── core/
│   │   │   └── db/
│   │   │       ├── index.ts   # Pool + Drizzle instance
│   │   │       └── schema/
│   │   │           ├── index.ts
│   │   │           └── rag.schema.ts  # projects + documents tables
│   │   ├── repositories/
│   │   │   ├── base.repository.ts
│   │   │   ├── project.repository.ts
│   │   │   └── document.repository.ts
│   │   └── ai/
│   │       ├── embeddings.ts  # Embedding generation helpers
│   │       └── retrieval.ts   # Vector search + context building
│   └── instrumentation.ts     # Bootstrap
├── drizzle/                   # Generated migrations
├── drizzle.config.ts
├── next.config.ts
├── tsconfig.json
├── package.json
└── .env.example
```

## Environment Variables

```
DATABASE_URL=postgresql://user:pass@localhost:5432/rag_poc
OPENAI_API_KEY=sk-...
USED_LLM=gpt-4.1
```

## Patterns Reused from finances-manager

- Drizzle ORM setup with `pg` pool (`src/lib/core/db/index.ts`)
- Pool configuration constants (dev/prod sizing)
- Abstract `BaseRepository` with typed CRUD operations
- Bootstrap via `instrumentation.ts` with DB health check
- `drizzle.config.ts` structure
- `tsconfig.json` path aliases (`@/*` → `src/*`, `@/scripts/*` → `scripts/*`)
- `next.config.ts` with standalone output, React Compiler, Turbopack
- Scripts in top-level `scripts/` directory
