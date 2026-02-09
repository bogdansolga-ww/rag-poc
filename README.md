# RAG POC

A Retrieval-Augmented Generation proof of concept for querying codebases using natural language. Ingest source files into a vector database, then ask questions about the code through a streaming chat interface.

## How It Works

1. **Ingest** a codebase — files are chunked, embedded via OpenAI, and stored in PostgreSQL with pgvector
2. **Query** through the chat UI — your question is embedded and matched against stored documents using cosine similarity
3. **Answer** — the top-matching source files are injected as context into a GPT-4 prompt, which streams a response with source references

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 16 (App Router, Turbopack) |
| Runtime | Bun |
| AI | Vercel AI SDK v6, OpenAI (GPT-4.1 + text-embedding-3-small) |
| Database | PostgreSQL + pgvector |
| ORM | Drizzle ORM |
| Styling | Tailwind CSS v4 |
| Linting | Biome |

## Quick Start

```bash
bun install
cp .env.example .env        # add your OPENAI_API_KEY
bun run db:setup             # create database + pgvector extension
bun run db:migrate           # run migrations
bun run ingest --path /path/to/project --name my-project
bun run dev                  # http://localhost:3000
```

See [docs/getting-started.md](docs/getting-started.md) for detailed setup instructions.

## Architecture

```
pages / API routes  →  services  →  repositories  →  database
```

Enforced by automated architecture checks in git hooks.

## Scripts

| Command | Description |
|---------|-------------|
| `bun run dev` | Start dev server with Turbopack |
| `bun run build` | Production build |
| `bun run ingest` | Ingest a codebase into the vector DB |
| `bun run lint` | Run Biome linter |
| `bun run type-check` | TypeScript type checking |
| `bun run hooks:install` | Install git hooks (pre-commit, pre-push) |
| `bun run db:setup` | Create database and pgvector extension |
| `bun run db:migrate` | Run Drizzle migrations |
| `bun run db:studio` | Open Drizzle Studio |
