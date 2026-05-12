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
});

const Response404JSONSchema = z.object({
	success: z.literal(false),
	error: z.object({
		message: z.string(),
	}),
});

const route = createRoute({
	operationId: "getNotification",
	summary: "Get notification",
	description:
		"Returns a single notification belonging to the authenticated user.",
	tags: ["notifications"],
	method: "get",
	path: "/",
	request: {
		params: RequestParamSchema,
	},
	responses: {
		200: {
			description: "Notification found.",
			content: {
				"application/json": {
					schema: Response200JSONSchema,
				},
			},
		},
		404: {
			description: "Notification not found.",
			content: {
				"application/json": {
					schema: Response404JSONSchema,
				},
			},
		},
	},
});

const getNotification = new OpenAPIHono<DatabaseEnv & RequireAuthEnv>().openapi(
	route,
	async (c) => {
		const prisma = c.get("prisma");
		const user = c.get("user");
		const { notificationId } = c.req.valid("param");

		try {
			const data = await prisma.notification.findUniqueOrThrow({
				where: { id: notificationId, userId: user.id },
			});
			return c.json(
				{
					success: true,
					data: {
						...data,
						id: NotificationSchema.shape.id.parse(data.id),
					},
				},
				200,
			);
		} catch (e) {
			if (
				e instanceof Prisma.PrismaClientKnownRequestError &&
				e.code === "P2025"
			) {
				const error = { message: "Notification not found." };
				return c.json({ success: false, error }, 404);
			}
			throw e;
		}
	},
);

export default getNotification;
