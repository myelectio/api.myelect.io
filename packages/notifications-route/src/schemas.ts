import { NotificationSchema } from "@api.myelect.io/database-middleware/schemas";
import { z } from "@hono/zod-openapi";

export const NotificationIdSchema = z.pipe(
	z.templateLiteral([z.int()]).transform((value) => parseInt(value, 10)),
	NotificationSchema.shape.id,
);
