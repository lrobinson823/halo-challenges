import { PrismaClient } from "../generated/prisma/client";

// One shared Prisma client (and connection pool) for the whole server.
// Every file imports this instance instead of creating its own.
const prisma = new PrismaClient();

export default prisma;
