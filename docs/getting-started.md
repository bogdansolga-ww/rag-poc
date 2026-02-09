# Getting Started

## Prerequisites

- **Bun** v1.3+ — [bun.sh](https://bun.sh)
- **PostgreSQL** 16+ with the **pgvector** extension
  - macOS: [Postgres.app](https://postgresapp.com/) (includes pgvector)
  - Linux: `apt install postgresql postgresql-16-pgvector`
- **OpenAI API key** with access to `gpt-4.1` and `text-embedding-3-small`

## 1. Install Dependencies

```bash
bun install
```

## 2. Environment Variables

```bash
cp .env.example .env
```

Edit `.env` and set your values:

```env
DATABASE_URL=postgresql://rag_poc_admin:<password>@localhost:5432/rag_poc
OPENAI_API_KEY=sk-...

# Optional
USED_LLM=gpt-4.1          # override chat model
DEBUG_LEVEL=info
```

## 3. Database Setup

Create the database, user, and pgvector extension:

```bash
bun run db:setup
```

This runs `scripts/db/setup-database.sh`, which:
- Creates the `rag_poc_admin` user
- Creates the `rag_poc` database
- Installs the `vector` extension

Then run migrations to create the tables:

```bash
bun run db:migrate
```

This creates two tables:
- **projects** — project metadata (name, base path, file extensions)
- **documents** — file content with 1536-dimensional vector embeddings

## 4. Ingest a Codebase

```bash
bun run ingest --path /absolute/path/to/project --name project-name
```

Options:
- `--path` — absolute path to the project root (required)
- `--name` — project identifier stored in the database (required)
- `--extensions` — comma-separated file extensions (default: `ts,tsx,js,jsx,css,json,md`)

Example:

```bash
bun run ingest --path /Users/me/projects/my-app --name my-app
bun run ingest --path /Users/me/projects/api --name backend --extensions ts,js,json
```

The script is incremental — it uses SHA-256 checksums to skip unchanged files on re-runs.

## 5. Run the Dev Server

```bash
bun run dev
```

Open [http://localhost:3000](http://localhost:3000). Select a project from the dropdown, type a question about the code, and get a streaming answer with source references.

## 6. Install Git Hooks (Optional)

```bash
bun run hooks:install
```

This installs:
- **pre-commit** — architecture check, type-check, Biome lint (with auto-fix)
- **pre-push** — parallel checks: type-check, lint, file size, architecture

Bypass when needed: `git commit --no-verify` / `git push --no-verify`

## Project Structure

```
src/
  app/
    api/chat/route.ts         # Chat streaming endpoint
    api/projects/route.ts     # Project list endpoint
    page.tsx                  # Chat UI
  lib/
    ai/                       # Embeddings and retrieval
    config/prompts/           # System prompt templates (.md)
    core/db/                  # Database connection and schema
    repositories/             # Data access layer
    services/                 # Business logic
scripts/
    db/                       # Database setup and backup
    ingest.ts                 # Codebase ingestion
    validate/                 # Architecture checks
    git-hooks/                # Git hook sources
```

## Useful Commands

```bash
bun run lint          # Biome check
bun run lint:fix      # Auto-fix lint issues
bun run type-check    # TypeScript --noEmit
bun run db:studio     # Drizzle Studio (database GUI)
```
