-- Initialize extensions for RAG POC
-- Creates the pgvector extension for embedding storage

CREATE EXTENSION IF NOT EXISTS vector;

-- Note: Tables will be created via Drizzle migrations
-- This script only creates the extension
