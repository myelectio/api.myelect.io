import { UserSchema } from "@api.myelect.io/database-middleware/schemas";
import { z } from "@hono/zod-openapi";

export const UserIdSchema = z.pipe(
	z.templateLiteral([z.int()]).transform((value) => parseInt(value, 10)),
	UserSchema.shape.id,
);
