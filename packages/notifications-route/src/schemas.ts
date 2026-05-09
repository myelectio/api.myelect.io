import { NotificationSchema } from "@api.myelect.io/database-middleware/schemas";
import * as z from "zod/mini";

export const NotificationIdSchema = z.pipe(
	z.transform((value) =>
		typeof value === "string" ? parseInt(value, 10) : value,
	),
	NotificationSchema.shape.id,
);
