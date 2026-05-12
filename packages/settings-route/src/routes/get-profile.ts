import type { RequireAuthEnv } from "@api.myelect.io/auth-middleware";
import { UserSchema } from "@api.myelect.io/database-middleware/schemas";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: UserSchema,
});

const route = createRoute({
	operationId: "getProfile",
	summary: "Get profile",
	description: "Returns the current user profile.",
	tags: ["settings"],
	method: "get",
	path: "/",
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

const getProfile = new OpenAPIHono<RequireAuthEnv>().openapi(route, (c) =>
	c.json({ success: true, data: c.get("user") }, 200),
);

export default getProfile;
