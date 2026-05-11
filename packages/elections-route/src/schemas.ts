import type { VotingMethod } from "@api.myelect.io/database-middleware";
import {
	BallotVoteSchema,
	ClubSchema,
	ElectionPositionSchema,
	ElectionSchema,
	UserSchema,
} from "@api.myelect.io/database-middleware/schemas";
import { z } from "@hono/zod-openapi";

export const UserIdSchema = z.pipe(
	z.templateLiteral([z.int()]).transform((value) => parseInt(value, 10)),
	UserSchema.shape.id,
);

export const ClubIdSchema = z.pipe(
	z.templateLiteral([z.int()]).transform((value) => parseInt(value, 10)),
	ClubSchema.shape.id,
);

export const ElectionIdSchema = z.pipe(
	z.templateLiteral([z.int()]).transform((value) => parseInt(value, 10)),
	ElectionSchema.shape.id,
);

export const ElectionPositionIdSchema = z.pipe(
	z.templateLiteral([z.int()]).transform((value) => parseInt(value, 10)),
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
