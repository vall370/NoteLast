# Gemini CLI Context

This file provides context for the Gemini CLI to understand the project and its conventions.

## Project Overview

This project is the backend for an Evernote clone. It provides a RESTful API for managing notes, files, and user authentication.

## Tech Stack

- Node.js
- TypeScript
- Express.js
- Prisma
- PostgreSQL
- Redis
- Docker

## Getting Started

To get started, you will need to have Node.js, pnpm, and Docker installed.

1.  Install dependencies: `pnpm install`
2.  Start the database and other services: `docker-compose up -d`
3.  Run database migrations: `pnpm prisma migrate dev`
4.  Start the server: `pnpm dev`

## Available Commands

- `pnpm dev`: Starts the development server.
- `pnpm build`: Compiles the TypeScript code.
- `pnpm start`: Starts the production server.
- `pnpm test`: Runs the tests.
- `pnpm lint`: Lints the code.
- `pnpm prisma migrate dev`: Runs database migrations.
