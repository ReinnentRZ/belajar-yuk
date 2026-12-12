#!/bin/sh
set -e

echo "[entrypoint] Syncing Prisma schema to PostgreSQL..."
node ./node_modules/prisma/build/index.js db push --skip-generate

if [ -f "./prisma/seed.mjs" ]; then
  echo "[entrypoint] Running idempotent database seed..."
  node ./prisma/seed.mjs
fi

echo "[entrypoint] Starting Next.js standalone server..."
exec node ./server.js
