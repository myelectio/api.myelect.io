import { createPrisma, type PrismaClient } from "@api.myelect.io/database";
import type { D1Database } from "@cloudflare/workers-types";
import { createMiddleware } from "hono/factory";

export type DatabaseEnv = {
	Bindings: {
		DATABASE?: D1Database;
	};
	Variables: {
		prisma: PrismaClient;
	};
};

const databaseMiddleware = createMiddleware<DatabaseEnv>(async (c, next) => {
	if (!c.env.DATABASE) throw new Error("Missing DATABASE binding.");

	const prisma = createPrisma(c.env.DATABASE);
	c.set("prisma", prisma);
	await next();
});

export default databaseMiddleware;

export * from "@api.myelect.io/database";
export * from "@api.myelect.io/database/schemas";
