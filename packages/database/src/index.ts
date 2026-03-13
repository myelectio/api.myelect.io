import type { D1Database } from "@cloudflare/workers-types";
import { PrismaD1 } from "@prisma/adapter-d1";
import { PrismaClient } from "./generated/prisma/client";

export function createPrisma(d1: D1Database) {
	const adapter = new PrismaD1(d1);
	const prisma = new PrismaClient({ adapter });
	return prisma;
}

export * from "./generated/prisma/client";
