import { authMiddleware, requireAuth } from "@api.myelect.io/auth-middleware";
import { databaseMiddleware } from "@api.myelect.io/database-middleware";
import { OpenAPIHono } from "@hono/zod-openapi";

const elections = new OpenAPIHono<{ Bindings: CloudflareBindings }>();
elections.use(databaseMiddleware);
elections.use(authMiddleware);
elections.use(requireAuth);

export default elections;
