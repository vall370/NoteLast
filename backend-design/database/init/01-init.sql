-- Initialize EvernoteClone Database

-- Create extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Create database user (if not exists)
DO
$do$
BEGIN
   IF NOT EXISTS (
      SELECT FROM pg_catalog.pg_roles
      WHERE  rolname = 'evernote_user') THEN

      CREATE ROLE evernote_user LOGIN PASSWORD 'evernote_password';
   END IF;
END
$do$;

-- Grant permissions
GRANT ALL PRIVILEGES ON DATABASE evernote_clone TO evernote_user;
GRANT ALL ON SCHEMA public TO evernote_user;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO evernote_user;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO evernote_user;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO evernote_user;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO evernote_user;
