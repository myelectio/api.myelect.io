import {
	authMiddleware,
	requireAuth,
	requireSuperAdmin,
} from "@api.myelect.io/auth-middleware";
import {
	type DatabaseEnv,
	databaseMiddleware,
} from "@api.myelect.io/database-middleware";
import { UserSchema } from "@api.myelect.io/database-middleware/schemas";
import { createRoute, defineOpenAPIRoute, z } from "@hono/zod-openapi";

const Response200JSONSchema = z.object({
	success: z.boolean(),
	data: z.array(UserSchema),
});

const route = createRoute({
	operationId: "getUsers",
	summary: "Get users",
	description: "Returns all users.",
	tags: ["users"],
	method: "get",
	path: "/users",
	middleware: [
		databaseMiddleware,
		authMiddleware,
		requireAuth,
		requireSuperAdmin,
	] as const,
	responses: {
		200: {
			description: "Users listed.",
			content: {
				"application/json": {
					schema: Response200JSONSchema,
				},
			},
		},
	},
});

export default defineOpenAPIRoute<typeof route, DatabaseEnv>({
	route,
	handler: async (c) => {
		const prisma = c.get("prisma");
		const users = await prisma.user.findMany();
		return c.json(
			{
				success: true,
				data: users.map((user) => ({
					...user,
					id: UserSchema.shape.id.parse(user.id),
				})),
			},
			200,
		);
	},
});
