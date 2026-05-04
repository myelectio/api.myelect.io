import {
	ElectionSchema,
	VotingMethod,
} from "@api.myelect.io/database-middleware";
import { z } from "@hono/zod-openapi";

export const ElectionCreateSchema = z.object({
	title: z.string().min(1, "Election title cannot be empty"),
	description: z.string().min(1, "Election description cannot be empty"),
	clubId: ElectionSchema.shape.clubId,
});

export const ElectionPositionCreateSchema = z.object({
	title: z.string().min(1),
	winnersCount: z.number().int().min(1).default(1),
	method: z.enum(VotingMethod).default(VotingMethod.PLURALITY),
});

export const ElectionCandidateCreateSchema = z.object({
	userId: z.number().int().positive(),
	manifesto: z.string().min(1),
});

export const ElectionCandidateUpdateSchema = z.object({
	manifesto: z.string().min(1),
});

export const ValidationModeSchema = z.enum(["DRAFT", "COMPLETE"]);

export const BallotVoteSchema = z.object({
	positionId: z.number().int().positive(),
	candidateId: z.number().int().positive(),
	preference: z.number().int().min(1),
});

export const BallotUpdateSchema = z.object({
	votes: z.array(BallotVoteSchema).min(1),
});

export type ContestedPosition = {
	id: number;
	method: VotingMethod;
	candidates: { userId: number }[];
};
