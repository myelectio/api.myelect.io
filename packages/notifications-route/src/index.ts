import { authMiddleware, requireAuth } from "@api.myelect.io/auth-middleware";
import { databaseMiddleware } from "@api.myelect.io/database-middleware";
import { OpenAPIHono } from "@hono/zod-openapi";
import clearNotifications from "./routes/clear-notifications";
import deleteNotification from "./routes/delete-notification";
import getNotification from "./routes/get-notification";
import getNotifications from "./routes/get-notifications";

const notifications = new OpenAPIHono()
	.use(databaseMiddleware)
	.use(authMiddleware)
	.use(requireAuth)

	.route("/", getNotifications)
	.route("/", clearNotifications)
	.route("/:notificationId", getNotification)
	.route("/:notificationId", deleteNotification);

export default notifications;
