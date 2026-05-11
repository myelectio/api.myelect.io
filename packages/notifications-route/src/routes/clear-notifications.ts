import type { RequireAuthEnv } from "@api.myelect.io/auth-middleware";
import type { DatabaseEnv } from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: z.object({
		count: z.int(),
	}),
	error: z.never(),
});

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
					schema: Response200JSONSchema,
				},
			},
		},
	},
});

const clearNotifications = new OpenAPIHono<
	DatabaseEnv & RequireAuthEnv
>().openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const user = c.get("user");

	const data = await prisma.notification.deleteMany({
		where: { userId: user.id },
	});
	return c.json({ success: true, data }, 200);
});

export default clearNotifications;
