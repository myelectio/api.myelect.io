import type { RequireAuthEnv } from "@api.myelect.io/auth-middleware";
import {
	type DatabaseEnv,
	NotificationSchema,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

const route = createRoute({
	operationId: "getNotifications",
	summary: "Get notifications",
	description: "Returns the authenticated user's notifications.",
	tags: ["notifications"],
	method: "get",
	path: "/",
	request: {
		query: z.object({
			type: NotificationSchema.shape.type.optional(),
			limit: z.int().min(1).max(100).default(20),
			cursor: NotificationSchema.shape.id.optional(),
		}),
	},
	responses: {
		200: {
			description: "Notifications found.",
			content: {
				"application/json": {
					schema: z.array(NotificationSchema),
				},
			},
			headers: z.object({
				Link: z.string().exactOptional(),
			}),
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
		},
		orderBy: { createdAt: "desc" },
		take: limit + 1,
		...(cursor && { cursor: { id: cursor } }),
	});

	const nextLink = (() => {
		if (notifications.length <= limit) return undefined;

		const url = new URL(c.req.url);
		url.searchParams.set("cursor", `${notifications[limit - 1]?.id}`);
		return url.toString();
	})();

	return c.json(notifications.slice(0, limit), 200, {
		...(nextLink && {
			Link: `<${nextLink}>; rel="next"`,
		}),
	});
});

export default getNotifications;
