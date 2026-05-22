import type { DatabaseEnv } from "@api.myelect.io/database-middleware";
import { BallotVoteSchema } from "@api.myelect.io/database-middleware/schemas";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { hashValue } from "../lib/crypto";
import { ElectionIdSchema } from "../schemas";

const RequestParamSchema = z.object({
	electionId: ElectionIdSchema,
});

const RequestQuerySchema = z.object({
	token: z.string().nonempty("Voting token cannot be empty"),
});

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: z.object({
		ballot: z.object({
			votes: z.array(BallotVoteSchema.omit({ ballotId: true })),
		}),
	}),
});

const Response400JSONSchema = z.object({
	success: z.literal(false),
	error: z.object({
		message: z.string(),
	}),
});

const route = createRoute({
	operationId: "verifyBallot",
	summary: "Verify ballot",
	description:
		"Allows a voter to verify their ballot after the election ends using their raw token. No authentication required — token is the only credential. Returns the voter's ballot with all votes for audit purposes.",
	tags: ["voting"],
	method: "get",
	path: "/",
	request: {
		params: RequestParamSchema,
		query: RequestQuerySchema,
	},
	responses: {
		200: {
			description: "Ballot verified successfully.",
			content: {
				"application/json": {
					schema: Response200JSONSchema,
				},
			},
		},
		400: {
			description: "Election has not ended yet.",
			content: {
				"application/json": {
					schema: Response400JSONSchema,
				},
			},
		},
		401: {
			description: "Invalid voting token.",
			content: {
				"application/json": {
					schema: Response400JSONSchema,
				},
			},
		},
		404: {
			description: "No vote has been cast with this token.",
			content: {
				"application/json": {
					schema: Response400JSONSchema,
				},
			},
		},
	},
});

export default new OpenAPIHono<DatabaseEnv>().openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const { token } = c.req.valid("query");

	const tokenHash = await hashValue(token);
	const session = await prisma.votingSession.findUnique({
		where: { tokenHash, electionId: c.req.valid("param").electionId },
		select: {
			usedAt: true,
			ballot: {
				select: {
					votes: {
						select: { positionId: true, candidateId: true, preference: true },
						orderBy: [{ positionId: "asc" }, { preference: "asc" }],
					},
				},
			},
		},
	});

	if (!session) {
		const error = { message: "Invalid voting token" };
		return c.json({ success: false, error }, 401);
	}

	if (!session.usedAt || !session.ballot) {
		const error = { message: "No vote has been cast with this token" };
		return c.json({ success: false, error }, 404);
	}

	// if (session.election.status !== ElectionStatus.ENDED) {
	// 	const error = {
	// 		message: "Ballot verification is only available after the election ends",
	// 	};
	// 	return c.json({ success: false, error }, 400);
	// }

	return c.json(
		{
			success: true,
			data: {
				ballot: {
					votes: session.ballot.votes.map((vote) => ({
						...vote,
						positionId: BallotVoteSchema.shape.positionId.parse(
							vote.positionId,
						),
						candidateId: BallotVoteSchema.shape.candidateId.parse(
							vote.candidateId,
						),
					})),
				},
			},
		},
		200,
	);
});
