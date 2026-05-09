import type { RequireAuthEnv } from "@api.myelect.io/auth-middleware";
import { UserSchema } from "@api.myelect.io/database-middleware/schemas";
import { createRoute, OpenAPIHono } from "@hono/zod-openapi";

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
					schema: UserSchema,
				},
			},
		},
	},
});

const getProfile = new OpenAPIHono<RequireAuthEnv>().openapi(route, (c) =>
	c.json(c.get("user")),
);

export default getProfile;
