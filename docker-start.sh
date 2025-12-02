#!/bin/bash
# Docker startup script - runs db:migrate:force before starting the server

echo "🔄 Running database migrations..."
npm run db:migrate:force

if [ $? -eq 0 ]; then
    echo "✅ Migrations completed successfully"

    # Check if running in development mode
    if [ "$NODE_ENV" = "development" ]; then
        echo "🚀 Starting Node.js server in DEVELOPMENT mode with nodemon (hot reload)..."
        npm run start
    else
        echo "🚀 Starting Node.js server in PRODUCTION mode..."
        npm start
    fi
else
    echo "❌ Migration failed"
    exit 1
fi
