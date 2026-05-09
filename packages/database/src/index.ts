import { PrismaD1 } from "@prisma/adapter-d1";
import { PrismaClient } from "./generated/prisma/client";

export const createPrisma = (d1: ConstructorParameters<typeof PrismaD1>[0]) =>
	new PrismaClient({ adapter: new PrismaD1(d1) });

export * from "./generated/prisma/client";
