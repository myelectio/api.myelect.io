import { PrismaD1 } from "@prisma/adapter-d1";
import { PrismaClient } from "./generated/prisma/client";

export function createPrisma(d1: ConstructorParameters<typeof PrismaD1>[0]) {
	const adapter = new PrismaD1(d1);
	return new PrismaClient({ adapter });
}

export * from "./generated/prisma/client";
