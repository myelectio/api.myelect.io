import type { RequireAuthEnv } from "@api.myelect.io/auth-middleware";
import type { DatabaseEnv } from "@api.myelect.io/database-middleware";
import { NotificationSchema } from "@api.myelect.io/database-middleware/schemas";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

const RequestQuerySchema = z.object({
	type: NotificationSchema.shape.type.exactOptional(),

	limit: z.int().min(1).max(100).default(20),
	cursor: NotificationSchema.shape.id.exactOptional(),
});

const Response200HeaderSchema = z.object({
	Link: z.templateLiteral(["<", z.httpUrl(), '>; rel="next"']).exactOptional(),
});

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: z.array(NotificationSchema),
	error: z.never(),
});

const route = createRoute({
	operationId: "getNotifications",
	summary: "Get notifications",
	description: "Returns the authenticated user's notifications.",
	tags: ["notifications"],
	method: "get",
	path: "/",
	request: {
		query: RequestQuerySchema,
	},
	responses: {
		200: {
			description: "Notifications found.",
			content: {
				"application/json": {
					schema: Response200JSONSchema,
				},
			},
			headers: Response200HeaderSchema,
		},
	},
});

const getNotifications = new OpenAPIHono<
	DatabaseEnv & RequireAuthEnv
>().openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const user = c.get("user");
	const query = c.req.valid("query");
	const { type, limit, cursor } = query;

	const notifications = await prisma.notification.findMany({
		where: {
			userId: user.id,
			...(type && { type }),
		},
		orderBy: { createdAt: "desc" },
		take: limit + 1,
		...(cursor && { cursor: { id: cursor } }),
	});

	if (notifications.length > limit) {
		const nextURL = new URL(c.req.url);
		nextURL.searchParams.set(
			"cursor" satisfies keyof typeof query,
			`${notifications[limit - 1]?.id}`,
		);

		return c.json(
			{
				success: true,
				data: notifications.slice(0, limit).map((notification) => ({
					...notification,
					id: NotificationSchema.shape.id.parse(notification.id),
				})),
			},
			200,
			{
				Link: `<${nextURL}>; rel="next"`,
			},
		);
	}

	return c.json(
		{
			success: true,
			data: notifications.map((notification) => ({
				...notification,
				id: NotificationSchema.shape.id.parse(notification.id),
			})),
		},
		200,
	);
});

export default getNotifications;
