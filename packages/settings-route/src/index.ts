import { authMiddleware, requireAuth } from "@api.myelect.io/auth-middleware";
import { databaseMiddleware } from "@api.myelect.io/database-middleware";
import { OpenAPIHono } from "@hono/zod-openapi";
import getProfile from "./routes/get-profile";

const settings = new OpenAPIHono()
	.use(databaseMiddleware)
	.use(authMiddleware)
	.use(requireAuth)
	.route("/profile", getProfile);

export default settings;
