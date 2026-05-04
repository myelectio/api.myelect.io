import type { RequireAuthEnv } from "@api.myelect.io/auth-middleware";
import {
	type DatabaseEnv,
	NotificationSchema,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

const NotificationQuerySchema = z.object({
	type: NotificationSchema.shape.type.optional(),
	limit: z.coerce
		.number()
		.int()
		.min(1)
		.max(100)
		.default(20)
		.openapi({ example: 20 }),
	cursor: z.coerce.number().int().positive().optional(),
});

const GetNotificationsResponseSchema = z.object({
	notifications: z.array(NotificationSchema),
	nextCursor: z.number().nullable(),
});

const route = createRoute({
	operationId: "getNotifications",
	summary: "Get notifications",
	description: "Returns the authenticated user's notifications.",
	tags: ["notifications"],
	method: "get",
	path: "/",
	request: {
		query: NotificationQuerySchema,
	},
	responses: {
		200: {
			description: "Notifications found.",
			content: {
				"application/json": {
					schema: GetNotificationsResponseSchema,
				},
			},
		},
	},
});

const getNotifications = new OpenAPIHono<DatabaseEnv & RequireAuthEnv>();
getNotifications.openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const user = c.get("user");
	const { type, limit, cursor } = c.req.valid("query");

	const notifications = await prisma.notification.findMany({
		where: {
			userId: user.id,
			...(type && { type }),
			...(cursor && { id: { lt: cursor } }),
		},
		orderBy: { createdAt: "desc" },
		take: limit,
	});

	const nextCursor =
		notifications.length === limit
			? (notifications[notifications.length - 1]?.id ?? null)
			: null;

	return c.json({ notifications, nextCursor }, 200);
});

export default getNotifications;
