import type { RequireAuthEnv } from "@api.myelect.io/auth-middleware";
import {
	type DatabaseEnv,
	NotificationSchema,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

const route = createRoute({
	operationId: "deleteNotification",
	summary: "Delete notification",
	description:
		"Deletes a single notification belonging to the authenticated user.",
	tags: ["notifications"],
	method: "delete",
	path: "/:notificationId",
	request: {
		params: z.object({
			notificationId: NotificationSchema.shape.id,
		}),
	},
	responses: {
		200: {
			description: "Notification deleted.",
			content: {
				"application/json": {
					schema: z.object({
						message: z.string(),
					}),
				},
			},
		},
		400: {
			description: "Failed to delete notification.",
			content: {
				"application/json": {
					schema: z.object({
						error: z.string(),
					}),
				},
			},
		},
		403: {
			description: "Unauthorized.",
			content: {
				"application/json": {
					schema: z.object({
						error: z.string(),
					}),
				},
			},
		},
		404: {
			description: "Notification not found.",
		},
	},
});

const deleteNotification = new OpenAPIHono<DatabaseEnv & RequireAuthEnv>();
deleteNotification.openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const user = c.get("user");
	const { notificationId } = c.req.valid("param");

	const notification = await prisma.notification.findUnique({
		where: { id: notificationId },
	});
	if (!notification) return c.notFound();

	if (notification.userId !== user.id) {
		return c.json({ message: "Unauthorized" }, 403);
	}

	try {
		await prisma.notification.delete({ where: { id: notificationId } });
		return c.json({ message: "Notification deleted" }, 200);
	} catch {
		return c.json({ message: "Failed to delete notification" }, 400);
	}
});

export default deleteNotification;
