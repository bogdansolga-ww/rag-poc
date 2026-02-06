#!/usr/bin/env bash

# Database setup script for RAG POC
# Creates the rag_poc database with pgvector extension
#
# Usage:
#   ./setup-database.sh

set -euo pipefail

# Configuration
POSTGRES_VERSION=18
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
POSTGRES_SUPERUSER=postgres

POSTGRES_DB=rag_poc
POSTGRES_APP_USER=rag_poc_admin
POSTGRES_APP_PASSWORD=0b10ccd92d4ebd243f503245edc322a57e4a033af8e8dd8e3aef4e4da056920a

# Detect machine and set Postgres location
CURRENT_MACHINE=$(hostname -s)
if [[ ${CURRENT_MACHINE} == 'MacStudio' ]]; then
  POSTGRES_LOCATION=/Volumes/NVMe/MacOS/Apps
elif [[ -d "/Applications/Postgres.app" ]]; then
  POSTGRES_LOCATION=/Applications
else
  POSTGRES_LOCATION=/Volumes/Media/MacOS/Apps
fi

PSQL="${POSTGRES_LOCATION}/Postgres.app/Contents/Versions/${POSTGRES_VERSION}/bin/psql"
CREATEDB="${POSTGRES_LOCATION}/Postgres.app/Contents/Versions/${POSTGRES_VERSION}/bin/createdb"

# Get project root directory
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INIT_SQL="${SCRIPT_DIR}/sql/init-extensions.sql"

echo "=== RAG POC Database Setup ==="
echo "Target database: ${POSTGRES_DB}"
echo ""

# Create user if it doesn't exist
echo "Ensuring user ${POSTGRES_APP_USER} exists..."
"${PSQL}" \
  --host="${POSTGRES_HOST}" \
  --port="${POSTGRES_PORT}" \
  --username="${POSTGRES_SUPERUSER}" \
  --dbname=postgres \
  --quiet \
  --command="
    DO \$\$
    BEGIN
      IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = '${POSTGRES_APP_USER}') THEN
        CREATE ROLE ${POSTGRES_APP_USER} WITH LOGIN PASSWORD '${POSTGRES_APP_PASSWORD}';
        RAISE NOTICE 'Created user ${POSTGRES_APP_USER}';
      ELSE
        RAISE NOTICE 'User ${POSTGRES_APP_USER} already exists';
      END IF;
    END
    \$\$;
  "

# Check if database already exists
DB_EXISTS=$("${PSQL}" \
  --host="${POSTGRES_HOST}" \
  --port="${POSTGRES_PORT}" \
  --username="${POSTGRES_SUPERUSER}" \
  --dbname=postgres \
  --tuples-only \
  --quiet \
  --command="SELECT 1 FROM pg_database WHERE datname='${POSTGRES_DB}'" | xargs)

if [[ "${DB_EXISTS}" == "1" ]]; then
  echo "Database '${POSTGRES_DB}' already exists."
  read -p "Do you want to drop and recreate it? [y/N] " -n 1 -r
  echo
  if [[ $REPLY =~ ^[Yy]$ ]]; then
    echo "Dropping database '${POSTGRES_DB}'..."
    "${PSQL}" \
      --host="${POSTGRES_HOST}" \
      --port="${POSTGRES_PORT}" \
      --username="${POSTGRES_SUPERUSER}" \
      --dbname=postgres \
      --quiet \
      --command="DROP DATABASE IF EXISTS ${POSTGRES_DB};"
  else
    echo "Setup cancelled"
    exit 0
  fi
fi

# Create database
echo "Creating database '${POSTGRES_DB}'..."
"${CREATEDB}" \
  --host="${POSTGRES_HOST}" \
  --port="${POSTGRES_PORT}" \
  --username="${POSTGRES_SUPERUSER}" \
  --owner="${POSTGRES_APP_USER}" \
  "${POSTGRES_DB}"

# Initialize pgvector extension
echo "Installing pgvector extension..."
"${PSQL}" \
  --host="${POSTGRES_HOST}" \
  --port="${POSTGRES_PORT}" \
  --username="${POSTGRES_SUPERUSER}" \
  --dbname="${POSTGRES_DB}" \
  --quiet \
  --file="${INIT_SQL}"

# Grant all privileges to application user
echo "Granting privileges to ${POSTGRES_APP_USER}..."
"${PSQL}" \
  --host="${POSTGRES_HOST}" \
  --port="${POSTGRES_PORT}" \
  --username="${POSTGRES_SUPERUSER}" \
  --dbname="${POSTGRES_DB}" \
  --quiet \
  --command="
    GRANT ALL PRIVILEGES ON DATABASE ${POSTGRES_DB} TO ${POSTGRES_APP_USER};
    GRANT ALL ON SCHEMA public TO ${POSTGRES_APP_USER};
    GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO ${POSTGRES_APP_USER};
    GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO ${POSTGRES_APP_USER};
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON TABLES TO ${POSTGRES_APP_USER};
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON SEQUENCES TO ${POSTGRES_APP_USER};
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON TYPES TO ${POSTGRES_APP_USER};
  "

echo ""
echo "=== Setup Complete ==="
echo "Database: ${POSTGRES_DB}"
echo "Owner: ${POSTGRES_APP_USER}"
echo "Extension: pgvector"
echo ""
echo "Next steps:"
echo "1. Verify your .env file has: DATABASE_URL=postgresql://${POSTGRES_APP_USER}:${POSTGRES_APP_PASSWORD}@${POSTGRES_HOST}:${POSTGRES_PORT}/${POSTGRES_DB}"
echo "2. Run 'bun db:migrate' to create tables from schema"
echo "3. Run 'bun run ingest --path /path/to/project --name my-project' to ingest a codebase"
echo ""
