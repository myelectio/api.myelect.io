import { NotificationSchema } from "@api.myelect.io/database-middleware/schemas";
import * as z from "zod/mini";

export const NotificationIdSchema = z.pipe(
	z.pipe(
		z.templateLiteral([z.int()]),
		z.transform((value) => parseInt(value, 10)),
	),
	NotificationSchema.shape.id,
);
