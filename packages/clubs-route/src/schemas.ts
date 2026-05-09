import {
	ClubSchema,
	EscalationRequestSchema,
	UserSchema,
} from "@api.myelect.io/database-middleware/schemas";
import * as z from "zod/mini";

export const ClubIdSchema = z.pipe(
	z.transform((value) =>
		typeof value === "string" ? parseInt(value, 10) : value,
	),
	ClubSchema.shape.id,
);

export const EscalationRequestIdSchema = z.pipe(
	z.transform((value) =>
		typeof value === "string" ? parseInt(value, 10) : value,
	),
	EscalationRequestSchema.shape.id,
);

export const UserIdSchema = z.pipe(
	z.transform((value) =>
		typeof value === "string" ? parseInt(value, 10) : value,
	),
	UserSchema.shape.id,
);
