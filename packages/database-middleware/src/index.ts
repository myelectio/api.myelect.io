import { createPrisma, type PrismaClient } from "@api.myelect.io/database";
import { createMiddleware } from "hono/factory";

export type DatabaseEnv = {
	Bindings: {
		DATABASE?: Parameters<typeof createPrisma>[0];
	};
	Variables: {
		prisma: PrismaClient;
	};
};

export const databaseMiddleware = (() => {
	let prisma: PrismaClient;

	return createMiddleware<DatabaseEnv>(async (c, next) => {
		if (!prisma) {
			if (!c.env.DATABASE) throw new Error("Missing DATABASE binding.");
			prisma = createPrisma(c.env.DATABASE);
		}
		c.set("prisma", prisma);
		await next();
	});
})();

export * from "@api.myelect.io/database";
export * from "./notifications";
