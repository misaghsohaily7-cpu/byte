import { pooledDatabaseUrl } from "./db-pool"
import { PrismaClient } from '@prisma/client'

// Database-writing Vitest suites must enter through `pnpm test`, whose wrapper
// validates the isolated byte_test database before setting this marker. This
// fail-closed guard prevents a direct Vitest invocation from loading `.env`
// and accidentally writing to a developer or production database.
if (process.env.NODE_ENV === 'test' && process.env.BYTE_DB_TARGET !== 'test') {
  throw new Error('Prisma access from tests is blocked; run the suite with `pnpm test` to use the isolated byte_test database.')
}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    ...(process.env.DATABASE_URL ? { datasourceUrl: pooledDatabaseUrl(process.env.DATABASE_URL, process.env.BYTE_DB_CONNECTION_LIMIT) } : {}),
    log:
      process.env.BYTE_LOG_PRISMA_QUERIES === '1'
        ? ['query', 'error', 'warn']
        : ['error'],
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db

