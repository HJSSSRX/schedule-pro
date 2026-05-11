import type { Config } from 'drizzle-kit'

export default {
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'sqlite',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? `file:${process.env.DATABASE_PATH ?? 'data/schedule-pro.db'}`,
  },
  verbose: true,
  strict: true,
} satisfies Config
