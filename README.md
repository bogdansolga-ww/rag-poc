# RAG POC - Codebase Knowledge Base

A Retrieval-Augmented Generation system for building a searchable knowledge base from software projects. Ingest source files into a vector database, then query them through a streaming chat interface using natural language.

Built as a proof of concept for the **RealGreen Systems** engineering team to enable natural-language exploration of their codebases — authentication flows, middleware pipelines, data access patterns, API design, and more.

## How It Works

```
                   ┌─────────────┐
                   │  Chat UI    │  Select project(s), ask questions
                   └──────┬──────┘
                          │ POST /api/chat
                          ▼
                   ┌─────────────┐
                   │ Chat Service│  Extract query, retrieve context, stream response
                   └──────┬──────┘
                          │
              ┌───────────┴───────────┐
              ▼                       ▼
     ┌────────────────┐      ┌───────────────┐
     │ Embed query     │      │ Load system   │
     │ (OpenAI         │      │ prompt (.md)  │
     │  1536-dim)      │      └───────┬───────┘
     └────────┬───────┘              │
              │                       │
              ▼                       ▼
     ┌────────────────┐      ┌───────────────┐
     │ pgvector        │      │ GPT-4.1       │
     │ cosine search   │─────▶│ stream answer │──▶ Response + sources
     │ (top 10 docs)   │      │ with context  │
     └────────────────┘      └───────────────┘
```

1. **Ingest** — source files are read, hashed (SHA-256), embedded via OpenAI, and stored in PostgreSQL with pgvector. Re-runs are incremental: only new/changed files are processed.
2. **Query** — your question is embedded and matched against stored documents using cosine similarity. The top 10 matching files become the LLM's context.
3. **Answer** — GPT-4.1 streams a response referencing specific source files. The UI shows which files were used and their similarity scores.

## Tech Stack

| Layer | Technology | Version |
|-------|-----------|---------|
| Framework | Next.js (App Router, Turbopack) | 16.1.6 |
| Runtime | Bun | 1.3.8 |
| AI SDK | Vercel AI SDK | 6.0.77 |
| LLM / Embeddings | OpenAI GPT-4.1 + text-embedding-3-small | — |
| Database | PostgreSQL + pgvector (1536-dim vectors) | 16+ |
| ORM | Drizzle ORM | 0.45.1 |
| Styling | Tailwind CSS | 4.1.18 |
| Linting | Biome | 2.3.14 |
| Language | TypeScript (strict) | 5.9.3 |

## Prerequisites

- **Bun** v1.3+ — [bun.sh](https://bun.sh)
- **PostgreSQL** 16+ with the **pgvector** extension
  - macOS: [Postgres.app](https://postgresapp.com/) (includes pgvector)
  - Linux: `apt install postgresql postgresql-16-pgvector`
- **OpenAI API key** — required for both embedding generation (ingestion) and chat
  - Get one at [platform.openai.com/api-keys](https://platform.openai.com/api-keys)
  - Must have access to `gpt-4.1` and `text-embedding-3-small`
  - **You must set this key before ingesting any codebase or using the chat**

## Quick Start

```bash
# 1. Install dependencies
bun install

# 2. Configure environment
cp .env.example .env
```

Edit `.env` and set your **OpenAI API key** (required) and database password:

```env
DATABASE_URL=postgresql://rag_poc_admin:<password>@localhost:5432/rag_poc
OPENAI_API_KEY=sk-your-openai-api-key-here
```

```bash
# 3. Set up database (PostgreSQL + pgvector)
bun run db:setup
bun run db:migrate

# 4. Ingest a codebase
bun run ingest --path /absolute/path/to/project --name "Project Name"

# 5. Start the dev server
bun run dev
# Open http://localhost:3000
```

See [docs/getting-started.md](docs/getting-started.md) for detailed setup instructions.

## Ingesting Real Green Projects

The ingestion script accepts any directory of source files:

```bash
# Ingest a .NET project (C# files)
bun run ingest \
  --path /path/to/RealGreenSystemsWebAPI \
  --name "RealGreen Systems API" \
  --extensions cs,csproj

# Ingest a frontend project
bun run ingest \
  --path /path/to/realgreen-frontend \
  --name "RealGreen Frontend" \
  --extensions ts,tsx,js,jsx,css,json

# Re-run to pick up changes (incremental — skips unchanged files)
bun run ingest --path /path/to/project --name "Project Name"
```

**Options:**
| Flag | Description | Default |
|------|-------------|---------|
| `--path` | Absolute path to project root | required |
| `--name` | Project identifier in the database | required |
| `--extensions` | Comma-separated file extensions | `ts,tsx,js,jsx,css,json,md` |

**Behavior:**
- Files are hashed with SHA-256; unchanged files are skipped on re-ingestion
- Embeddings are generated in batches of 50 using OpenAI `text-embedding-3-small`
- Directories like `node_modules`, `.git`, `dist`, `.next`, `build`, `bin`, `obj` are automatically excluded
- Deleted files are cleaned up from the database

See [docs/realgreen-trial-ingestion.md](docs/realgreen-trial-ingestion.md) for a worked example with the RealGreen Systems API.

## Architecture

```
src/
├── app/                          # Next.js App Router
│   ├── api/
│   │   ├── chat/route.ts         # POST — stream chat response
│   │   └── projects/route.ts     # GET  — list all projects
│   ├── layout.tsx                # Root layout
│   └── page.tsx                  # Chat UI (client component)
│
└── lib/
    ├── ai/
    │   ├── embeddings.ts         # Generate query embeddings (OpenAI)
    │   └── retrieval.ts          # Vector similarity search + context assembly
    │
    ├── config/
    │   ├── prompts.ts            # Load and interpolate .md prompt templates
    │   └── prompts/
    │       └── chat-system.md    # System prompt with {{context}} placeholder
    │
    ├── core/
    │   ├── constants.ts          # AI model names, DB pool config
    │   ├── db/
    │   │   ├── index.ts          # Drizzle instance + connection pool
    │   │   └── schema/
    │   │       └── rag.schema.ts # projects + documents tables (pgvector)
    │   ├── types/
    │   │   └── optional.ts       # Optional<T> monad
    │   └── utils/
    │       └── logger.ts         # Colored logger (replaces console.*)
    │
    ├── repositories/             # Data access layer
    │   ├── base.repository.ts    # Generic CRUD (AbstractBaseRepository<T>)
    │   ├── document.repository.ts# Vector search, upsert, stale cleanup
    │   └── project.repository.ts # Project CRUD + upsert
    │
    └── services/                 # Business logic
        ├── chat.service.ts       # Orchestrate retrieval + streaming
        └── project.service.ts    # Project listing
```

### Layer rules (enforced by git hooks)

```
pages / API routes  →  services  →  repositories  →  database
```

- API routes call **services**, never repositories or `db` directly
- Services call **repositories**, never `db` directly
- Validated automatically by `scripts/validate/architecture.sh` on every commit and push

### Database schema

**`projects`** — ingested project metadata

| Column | Type | Notes |
|--------|------|-------|
| id | serial PK | |
| name | text | unique |
| base_path | text | absolute path at ingestion time |
| file_extensions | text[] | e.g. `{cs, csproj}` |
| created_at | timestamp | |
| updated_at | timestamp | |

**`documents`** — source files with vector embeddings

| Column | Type | Notes |
|--------|------|-------|
| id | serial PK | |
| project_id | integer FK | cascade delete |
| file_path | text | relative to project root |
| content | text | full file content |
| embedding | vector(1536) | OpenAI text-embedding-3-small |
| language | text | derived from file extension |
| file_size | integer | bytes |
| checksum | text | SHA-256 for change detection |
| created_at | timestamp | |
| updated_at | timestamp | |

Unique constraint on `(project_id, file_path)` prevents duplicates.

## Environment Variables

```env
# Required
DATABASE_URL=postgresql://rag_poc_admin:<password>@localhost:5432/rag_poc
OPENAI_API_KEY=sk-...

# Optional
USED_LLM=gpt-4.1        # Override the chat model (default: gpt-4.1)
DEBUG_LEVEL=info         # Logging level: debug | info | warn | error
```

## Scripts

| Command | Description |
|---------|-------------|
| `bun run dev` | Start dev server with Turbopack |
| `bun run build` | Production build |
| `bun run start` | Start production server |
| `bun run ingest` | Ingest a codebase into the vector DB |
| `bun run lint` | Run Biome linter |
| `bun run lint:fix` | Auto-fix lint issues |
| `bun run type-check` | TypeScript type checking |
| `bun run hooks:install` | Install git hooks (pre-commit + pre-push) |
| `bun run db:setup` | Create database, user, and pgvector extension |
| `bun run db:migrate` | Run Drizzle migrations |
| `bun run db:generate` | Generate new migration from schema changes |
| `bun run db:studio` | Open Drizzle Studio (database GUI) |

## Extending the System

### Adding a new API endpoint

1. Create the route in `src/app/api/<name>/route.ts`
2. Add a service in `src/lib/services/<name>.service.ts`
3. Add a repository in `src/lib/repositories/<name>.repository.ts` if new data access is needed
4. Respect the layer hierarchy — the architecture check will block violations

### Customizing the system prompt

Edit `src/lib/config/prompts/chat-system.md`. The `{{context}}` placeholder is replaced at runtime with the retrieved source file contents.

### Changing AI models

Update `src/lib/core/constants.ts`:

```typescript
export const AI_MODELS = {
  EMBEDDING: "text-embedding-3-small",  // 1536 dimensions
  CHAT: "gpt-4.1",
} as const;
```

Or override the chat model at runtime via the `USED_LLM` environment variable.

### Adding new database tables

1. Define the schema in `src/lib/core/db/schema/`
2. Export from `src/lib/core/db/schema/index.ts`
3. Run `bun run db:generate` to create a migration
4. Run `bun run db:migrate` to apply it

## Code Quality

- **Biome** handles linting and formatting (config: `biome.jsonc`, line width: 120)
- **No `console.*`** — use the `logger` from `@/lib/core/utils/logger` everywhere
- **Git hooks** run architecture checks, type-checking, and linting on every commit/push
- Install hooks with `bun run hooks:install`
- **Bun only** — npm/npx/pnpm are blocked by hooks

## Development Notes

- The project uses **Bun** as the package manager and script runner — do not use npm or pnpm
- Path aliases: `@/*` maps to `src/*`, `@/scripts/*` maps to `scripts/*`
- The React Compiler is enabled for automatic memoization
- Production builds use `standalone` output mode for container deployment
- `console.*` calls are stripped in production builds (except `error` and `warn`)
