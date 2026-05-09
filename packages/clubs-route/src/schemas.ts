import {
	ClubSchema,
	EscalationRequestSchema,
	UserSchema,
} from "@api.myelect.io/database-middleware/schemas";
import * as z from "zod/mini";

export const ClubIdSchema = z.pipe(
	z.pipe(
		z.templateLiteral([z.int()]),
		z.transform((value) => parseInt(value, 10)),
	),
	ClubSchema.shape.id,
);

export const EscalationRequestIdSchema = z.pipe(
	z.pipe(
		z.templateLiteral([z.int()]),
		z.transform((value) => parseInt(value, 10)),
	),
	EscalationRequestSchema.shape.id,
);

export const UserIdSchema = z.pipe(
	z.pipe(
		z.templateLiteral([z.int()]),
		z.transform((value) => parseInt(value, 10)),
	),
	UserSchema.shape.id,
);
