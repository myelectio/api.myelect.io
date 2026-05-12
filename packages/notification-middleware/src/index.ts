import type { PrismaClient } from "@api.myelect.io/database-middleware";
import { createMiddleware } from "hono/factory";
import { Resend } from "resend";
import NotificationService from "./notifications";

export type NotificationEnv = {
	Bindings: {
		RESEND_API_KEY?: string;
	};
	Variables: {
		prisma?: PrismaClient;
		notificationService: NotificationService;
	};
};

export const notificationMiddleware = (() => {
	let notificationService: NotificationService;

	return createMiddleware<NotificationEnv>(async (c, next) => {
		const prisma = c.get("prisma");
		if (!prisma)
			throw new Error("notification must be mounted after databaseMiddleware.");
		if (!notificationService) {
			if (!c.env.RESEND_API_KEY)
				throw new Error("Missing RESEND_API_KEY binding.");
			const resend = new Resend(c.env.RESEND_API_KEY);
			notificationService = new NotificationService(prisma, resend);
		}
		c.set("notificationService", notificationService);
		await next();
	});
})();

export { NotificationService, Resend };
