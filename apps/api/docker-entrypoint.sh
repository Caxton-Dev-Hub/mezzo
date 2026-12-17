#!/bin/sh
set -e

if [ -n "$DATABASE_URL" ]; then
  node_modules/.bin/typeorm migration:run -d dist/platform/database/data-source.js
fi

exec "$@"
