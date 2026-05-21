import {
	authMiddleware,
	type RequireAuthEnv,
	requireAuth,
} from "@api.myelect.io/auth-middleware";
import {
	type DatabaseEnv,
	databaseMiddleware,
} from "@api.myelect.io/database-middleware";
import { UserSchema } from "@api.myelect.io/database-middleware/schemas";
import { createRoute, defineOpenAPIRoute, z } from "@hono/zod-openapi";

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: UserSchema,
});

const route = createRoute({
	operationId: "getProfile",
	summary: "Get profile",
	description: "Returns the current user profile.",
	tags: ["settings"],
	path: "/settings/profile",
	method: "get",
	middleware: [databaseMiddleware, authMiddleware, requireAuth] as const,
	responses: {
		200: {
			description: "Profile found.",
			content: {
				"application/json": {
					schema: Response200JSONSchema,
				},
			},
		},
	},
});

export default defineOpenAPIRoute<typeof route, DatabaseEnv & RequireAuthEnv>({
	route,
	handler: (c) => c.json({ success: true, data: c.get("user") }, 200),
});
