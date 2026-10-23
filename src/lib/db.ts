import { pooledDatabaseUrl } from "./db-pool"
import { PrismaClient } from '@prisma/client'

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

