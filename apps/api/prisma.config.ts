import { defineConfig } from 'prisma/config';

// Prisma does not read .env by itself: load it when it exists (local development).
// In CI, DATABASE_URL comes from the environment.
try {
  process.loadEnvFile();
} catch (error: unknown) {
  // No .env file: keep the current environment. Any other error (unreadable file) must show.
  if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
    throw error;
  }
}

// `prisma generate` and `prisma validate` work without a URL; migrations need one.
const databaseUrl = process.env['DATABASE_URL'];

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: databaseUrl === undefined ? {} : { url: databaseUrl },
});
