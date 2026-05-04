import { authMiddleware, requireAuth } from "@api.myelect.io/auth-middleware";
import { databaseMiddleware } from "@api.myelect.io/database-middleware";
import { OpenAPIHono } from "@hono/zod-openapi";
import clearNotifications from "./routes/clear-notifications";
import deleteNotification from "./routes/delete-notification";
import getNotifications from "./routes/get-notifications";

const notifications = new OpenAPIHono<{ Bindings: CloudflareBindings }>();
notifications.use(databaseMiddleware);
notifications.use(authMiddleware);
notifications.use(requireAuth);

notifications.route("/", getNotifications);
notifications.route("/", clearNotifications);
notifications.route("/:notificationId", deleteNotification);

export default notifications;
