import {
	type RequireAuthEnv,
	requireAuth,
} from "@api.myelect.io/auth-middleware";
import {
	type DatabaseEnv,
	NotificationType,
} from "@api.myelect.io/database-middleware";
import { Hono } from "hono";
import * as z from "zod";

const notificationsApp = new Hono<DatabaseEnv & RequireAuthEnv>();

export const NotificationQuerySchema = z.object({
	type: z.enum(NotificationType).optional(),
	limit: z.coerce.number().int().min(1).max(100).default(20),
	cursor: z.coerce.number().int().positive().optional(),
});

/**
 * GET /notifications
 * Returns the authenticated user's notifications.
 * Supports optional filtering by type and cursor-based pagination.
 * Query params: { type?: NotificationType, limit?: number, cursor?: number }
 */
notificationsApp.get("/", requireAuth, async (c) => {
	const prisma = c.get("prisma");
	const user = c.get("user");

	const query = NotificationQuerySchema.safeParse(c.req.query());
	if (!query.success) {
		return c.json({ error: z.treeifyError(query.error) }, 400);
	}

	const { type, limit, cursor } = query.data;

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
			? notifications[notifications.length - 1]?.id
			: null;

	return c.json({ notifications, nextCursor });
});

/**
 * DELETE /notifications/:notificationId
 * Deletes a single notification belonging to the authenticated user.
 */
notificationsApp.delete("/:notificationId", requireAuth, async (c) => {
	const prisma = c.get("prisma");
	const user = c.get("user");
	const notificationId = parseInt(c.req.param("notificationId"), 10);

	const notification = await prisma.notification.findUnique({
		where: { id: notificationId },
	});
	if (!notification) return c.notFound();

	if (notification.userId !== user.id) {
		return c.json({ error: "Unauthorized" }, 403);
	}

	try {
		await prisma.notification.delete({ where: { id: notificationId } });
		return c.json({ message: "Notification deleted" });
	} catch {
		return c.json({ error: "Failed to delete notification" }, 400);
	}
});

/**
 * DELETE /notifications
 * Clears all notifications for the authenticated user.
 */
notificationsApp.delete("/", requireAuth, async (c) => {
	const prisma = c.get("prisma");
	const user = c.get("user");

	try {
		await prisma.notification.deleteMany({ where: { userId: user.id } });
		return c.json({ message: "All notifications cleared" });
	} catch {
		return c.json({ error: "Failed to clear notifications" }, 400);
	}
});

export default notificationsApp;
