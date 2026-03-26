import { authMiddleware, requireAuth } from "@api.myelect.io/auth-middleware";
import { databaseMiddleware } from "@api.myelect.io/database-middleware";
import { OpenAPIHono } from "@hono/zod-openapi";
import getProfile from "./routes/get-profile";

const settings = new OpenAPIHono<{ Bindings: CloudflareBindings }>();
settings.use(databaseMiddleware);
settings.use(authMiddleware);
settings.use(requireAuth);
settings.route("/profile", getProfile);

export default settings;
