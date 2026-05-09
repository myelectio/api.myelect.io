import {
	ClubSchema,
	EscalationRequestSchema,
	UserSchema,
} from "@api.myelect.io/database-middleware/schemas";
import { z } from "@hono/zod-openapi";

export const ClubIdSchema = z.pipe(
	z.templateLiteral([z.int()]).transform((value) => parseInt(value, 10)),
	ClubSchema.shape.id,
);

export const EscalationRequestIdSchema = z.pipe(
	z.templateLiteral([z.int()]).transform((value) => parseInt(value, 10)),
	EscalationRequestSchema.shape.id,
);

export const UserIdSchema = z.pipe(
	z.templateLiteral([z.int()]).transform((value) => parseInt(value, 10)),
	UserSchema.shape.id,
);
