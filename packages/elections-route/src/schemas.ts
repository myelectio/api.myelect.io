import type { VotingMethod } from "@api.myelect.io/database-middleware";
import {
	BallotVoteSchema,
	ElectionPositionSchema,
	ElectionSchema,
	UserSchema,
} from "@api.myelect.io/database-middleware/schemas";
import * as z from "zod/mini";

export const UserIdSchema = z.pipe(
	z.transform((value) =>
		typeof value === "string" ? parseInt(value, 10) : value,
	),
	UserSchema.shape.id,
);

export const ElectionIdSchema = z.pipe(
	z.transform((value) =>
		typeof value === "string" ? parseInt(value, 10) : value,
	),
	ElectionSchema.shape.id,
);

export const ElectionPositionIdSchema = z.pipe(
	z.transform((value) =>
		typeof value === "string" ? parseInt(value, 10) : value,
	),
	ElectionPositionSchema.shape.id,
);

export const VotingSessionRequestSchema = z.object({
	electionId: ElectionSchema.shape.id,
});

export const VoteCastSchema = z.object({
	token: z.string().check(z.minLength(1, "Voting token cannot be empty")),
	votes: z
		.array(BallotVoteSchema)
		.check(z.minLength(1, "Votes cannot be empty")),
});

export type ContestedPosition = {
	id: number;
	method: VotingMethod;
	candidates: { userId: number }[];
};
