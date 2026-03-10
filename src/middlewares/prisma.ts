import { PrismaD1 } from "@prisma/adapter-d1";
import { createMiddleware } from "hono/factory";
import { PrismaClient } from "@/generated/prisma/client";

export type PrismaEnv = {
	Variables: {
		prisma: PrismaClient;
	};
};

const prisma = createMiddleware<PrismaEnv & { Bindings: CloudflareBindings }>(
	async (c, next) => {
		const adapter = new PrismaD1(c.env.DATABASE);
		const prisma = new PrismaClient({ adapter });
		c.set("prisma", prisma);
		await next();
	},
);

export default prisma;
