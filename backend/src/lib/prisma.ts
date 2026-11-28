import { PrismaClient } from '@prisma/client';

// Single shared Prisma client. Every PrismaClient instance opens its own
// connection pool, so the whole app must import this one instead of
// constructing new clients.
const prisma = new PrismaClient();

export default prisma;
