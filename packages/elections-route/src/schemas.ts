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
	z.string().transform((value) => parseInt(value, 10)),
	UserSchema.shape.id,
);

export const ClubIdSchema = z.pipe(
	z.string().transform((value) => parseInt(value, 10)),
	ClubSchema.shape.id,
);

export const ElectionIdSchema = z.pipe(
	z.string().transform((value) => parseInt(value, 10)),
	ElectionSchema.shape.id,
);

export const ElectionPositionIdSchema = z.pipe(
	z.string().transform((value) => parseInt(value, 10)),
	ElectionPositionSchema.shape.id,
);

export const ElectionPositionReorderSchema = z.object({
	positions: z
		.array(
			z.object({
				id: z.number().int().positive(),
				sortOrder: z.number().int().nonnegative(),
			}),
		)
		.min(1),
});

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
