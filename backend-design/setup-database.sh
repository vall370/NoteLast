#!/bin/bash

echo "🗄️ Setting up database schema..."

# Install Node 16 to avoid npm issues
docker run --rm \
  -v "/home/valle/EvernoteClone/backend-design":/app \
  -w /app \
  --network evernote-network \
  -e DATABASE_URL="postgresql://evernote_user:evernote_password@postgres:5432/evernote_clone" \
  node:16-alpine sh -c "
    echo 'Installing dependencies...'
    npm init -y > /dev/null 2>&1
    npm install prisma@5.6.0 @prisma/client@5.6.0 --no-package-lock > /dev/null 2>&1
    
    echo 'Generating Prisma client...'
    npx prisma generate
    
    echo 'Creating initial migration...'
    npx prisma migrate dev --name init --create-only
    
    echo 'Applying migration...'
    npx prisma migrate deploy
    
    echo '✅ Database schema created successfully!'
  "

echo "🔍 Verifying database tables..."
docker exec evernote-postgres psql -U evernote_user -d evernote_clone -c "
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
ORDER BY table_name;
"

echo "✅ Database setup complete!"