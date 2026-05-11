import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { createClient } from '@libsql/client'
import { drizzle } from 'drizzle-orm/libsql'
import * as schema from './schema'

const databaseUrl = process.env.DATABASE_URL ?? `file:${process.env.DATABASE_PATH ?? 'data/schedule-pro.db'}`

if (databaseUrl.startsWith('file:')) {
  const databasePath = databaseUrl.slice('file:'.length)
  const resolvedDatabasePath = path.isAbsolute(databasePath)
    ? databasePath
    : path.join(process.cwd(), databasePath)
  mkdirSync(path.dirname(resolvedDatabasePath), { recursive: true })
}

const globalForDb = globalThis as unknown as {
  client?: ReturnType<typeof createClient>
}

const client = globalForDb.client ?? createClient({ url: databaseUrl })

globalForDb.client = client

export const db = drizzle(client, { schema })
export { schema }
