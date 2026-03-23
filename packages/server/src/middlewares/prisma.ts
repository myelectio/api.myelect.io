import { createPrisma, type PrismaClient } from "@api.myelect.io/database";
import { createMiddleware } from "hono/factory";

export type PrismaEnv = {
	Variables: {
		prisma: PrismaClient;
	};
};

const prisma = createMiddleware<PrismaEnv & { Bindings: CloudflareBindings }>(
	async (c, next) => {
		const prisma = createPrisma(c.env.DATABASE);
		c.set("prisma", prisma);
		await next();
	},
);

export default prisma;
