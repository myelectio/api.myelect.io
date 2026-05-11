import type { RequireAuthEnv } from "@api.myelect.io/auth-middleware";
import { type DatabaseEnv, Prisma } from "@api.myelect.io/database-middleware";
import { NotificationSchema } from "@api.myelect.io/database-middleware/schemas";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { NotificationIdSchema } from "../schemas";

const RequestParamSchema = z.object({
	notificationId: NotificationIdSchema,
});

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: NotificationSchema,
	error: z.never(),
});

const route = createRoute({
	operationId: "deleteNotification",
	summary: "Delete notification",
	description:
		"Deletes a single notification belonging to the authenticated user.",
	tags: ["notifications"],
	method: "delete",
	path: "/",
	request: {
		params: RequestParamSchema,
	},
	responses: {
		200: {
			description: "Notification deleted.",
			content: {
				"application/json": {
					schema: Response200JSONSchema,
				},
			},
		},
		404: {
			description: "Notification not found.",
		},
	},
});

const deleteNotification = new OpenAPIHono<
	DatabaseEnv & RequireAuthEnv
>().openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const user = c.get("user");
	const { notificationId } = c.req.valid("param");

	try {
		const data = await prisma.notification.delete({
			where: { id: notificationId, user: { id: user.id } },
		});
		return c.json({ success: true, data }, 200);
	} catch (e) {
		if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025")
			return c.notFound();
		throw e;
	}
});

export default deleteNotification;
