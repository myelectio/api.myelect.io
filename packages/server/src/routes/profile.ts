import { UserSchema } from "@api.myelect.io/database/schemas";
import { createRoute, OpenAPIHono } from "@hono/zod-openapi";
import type { AuthEnv } from "@/middlewares/auth";

const profileRoute = new OpenAPIHono<AuthEnv>();

profileRoute.openapi(
	createRoute({
		operationId: "getProfile",
		summary: "Get profile",
		description: "Get current user profile.",
		tags: ["user"],
		method: "get",
		path: "/",
		responses: {
			200: {
				description: "User found.",
				content: {
					"application/json": {
						schema: UserSchema.openapi("User"),
					},
				},
			},
		},
	}),
	(c) => {
		const user = c.get("user");

		return c.json(user);
	},
);

export default profileRoute;
