import { NotificationSchema } from "@api.myelect.io/database-middleware/schemas";
import { z } from "@hono/zod-openapi";

export const NotificationIdSchema = z.pipe(
	z.string().transform((value) => parseInt(value, 10)),
	NotificationSchema.shape.id,
);
