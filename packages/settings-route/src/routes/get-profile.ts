import type { RequireAuthEnv } from "@api.myelect.io/auth-middleware";
import { UserSchema } from "@api.myelect.io/database-middleware";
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

const getProfile = new OpenAPIHono<RequireAuthEnv>();
getProfile.openapi(route, (c) => {
	const user = c.get("user");
	return c.json(user);
});

export default getProfile;
