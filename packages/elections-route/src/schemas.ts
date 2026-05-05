import {
	ElectionSchema,
	VotingMethod,
} from "@api.myelect.io/database-middleware";
import { z } from "@hono/zod-openapi";

export const ElectionCreateSchema = z.object({
	title: z.string().nonempty("Election title cannot be empty"),
	description: z.string().nonempty("Election description cannot be empty"),
	clubId: ElectionSchema.shape.clubId,
});

export const ElectionPositionCreateSchema = z.object({
	title: z.string().nonempty("Position title cannot be empty"),
	winnersCount: z.number().int().min(1).default(1),
	method: z.enum(VotingMethod).default(VotingMethod.PLURALITY),
});

export const ElectionCandidateCreateSchema = z.object({
	userId: z.number().int().positive(),
	manifesto: z.string().nonempty("Candidate manifesto cannot be empty"),
});

export const ElectionCandidateUpdateSchema = z.object({
	manifesto: z.string().nonempty("Candidate manifesto cannot be empty"),
});

export const BallotVoteSchema = z.object({
	positionId: z.number().int().positive(),
	candidateId: z.number().int().positive(),
	preference: z.number().int().min(1),
});

export const VotingSessionRequestSchema = z.object({
	electionId: z.number().int().positive(),
});

export const VoteCastSchema = z.object({
	token: z.string().nonempty("Voting token cannot be empty"),
	votes: z.array(BallotVoteSchema).min(1),
});

export const BallotVerifySchema = z.object({
	token: z.string().nonempty("Voting token cannot be empty"),
});

export type ContestedPosition = {
	id: number;
	method: VotingMethod;
	candidates: { userId: number }[];
};
