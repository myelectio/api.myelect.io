import type { RequireAuthEnv } from "@api.myelect.io/auth-middleware";
import type { DatabaseEnv } from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

const route = createRoute({
	operationId: "clearNotifications",
	summary: "Clear all notifications",
	description: "Clears all notifications for the authenticated user.",
	tags: ["notifications"],
	method: "delete",
	path: "/",
	responses: {
		200: {
			description: "All notifications cleared.",
			content: {
				"application/json": {
					schema: z.object({
						message: z.string(),
					}),
				},
			},
		},
		400: {
			description: "Failed to clear notifications.",
			content: {
				"application/json": {
					schema: z.object({
						message: z.string(),
					}),
				},
			},
		},
	},
});

const clearNotifications = new OpenAPIHono<DatabaseEnv & RequireAuthEnv>();
clearNotifications.openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const user = c.get("user");

	try {
		await prisma.notification.deleteMany({ where: { userId: user.id } });
		return c.json({ message: "All notifications cleared" }, 200);
	} catch {
		return c.json({ message: "Failed to clear notifications" }, 400);
	}
});

export default clearNotifications;
