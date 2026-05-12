import {
	type DatabaseEnv,
	ElectionStatus,
} from "@api.myelect.io/database-middleware";
import {
	ElectionResultSchema,
	ElectionRoundEliminatedSchema,
	ElectionRoundSchema,
	ElectionRoundTallySchema,
	ElectionWinnerSchema,
} from "@api.myelect.io/database-middleware/schemas";
import { notificationMiddleware } from "@api.myelect.io/notification-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { ElectionIdSchema } from "../schemas";

const RequestParamSchema = z.object({
	electionId: ElectionIdSchema,
});

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: z.array(
		ElectionResultSchema.safeExtend({
			winners: z.array(ElectionWinnerSchema),
			rounds: z.array(
				ElectionRoundSchema.safeExtend({
					tallies: z.array(ElectionRoundTallySchema),
					elliminated: z.array(ElectionRoundEliminatedSchema),
				}),
			),
		}),
	),
});

const ResponseErrorJSONSchema = z.object({
	success: z.literal(false),
	error: z.object({
		message: z.string(),
	}),
});

const route = createRoute({
	operationId: "getElectionResults",
	summary: "Get election results",
	description:
		"Returns computed results for all positions in an ENDED election. Returns 202 if election has ended but results are not yet computed.",
	tags: ["elections"],
	method: "get",
	path: "/",
	middleware: [notificationMiddleware] as const,
	request: {
		params: RequestParamSchema,
	},
	responses: {
		200: {
			description: "Results listed.",
			content: {
				"application/json": {
					schema: Response200JSONSchema,
				},
			},
		},
		202: {
			description: "Results are being computed.",
			content: {
				"application/json": {
					schema: ResponseErrorJSONSchema,
				},
			},
		},
		400: {
			description: "Results are not available until election ends.",
			content: {
				"application/json": {
					schema: ResponseErrorJSONSchema,
				},
			},
		},
		404: {
			description: "Election not found.",
			content: {
				"application/json": {
					schema: ResponseErrorJSONSchema,
				},
			},
		},
	},
});

export default new OpenAPIHono<DatabaseEnv>().openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const { electionId } = c.req.valid("param");

	const election = await prisma.election.findUnique({
		where: { id: electionId },
		select: { clubId: true, title: true, status: true },
	});
	if (!election) {
		const error = { message: "Election not found" };
		return c.json({ success: false, error }, 404);
	}
	if (election.status !== ElectionStatus.ENDED) {
		const error = { message: "Results are not available until election ends" };
		return c.json({ success: false, error }, 400);
	}

	const results = await prisma.electionResult.findMany({
		where: {
			position: { electionId },
		},
		include: {
			winners: true,
			rounds: {
				include: {
					tallies: true,
					eliminated: true,
				},
				orderBy: { roundNumber: "asc" },
			},
		},
	});

	if (results.length === 0) {
		const error = {
			message: "Results are being computed, please try again shortly",
		};
		return c.json({ success: false, error }, 202);
	}

	const notificationService = c.get("notificationService");
	c.executionCtx.waitUntil(
		notificationService.notifyResultsAvailable(
			electionId,
			election.title,
			election.clubId,
		),
	);

	return c.json(
		{
			success: true,
			data: results.map((result) => ({
				...result,
				winners: result.winners.map((winner) => ({
					...winner,
					positionId: ElectionWinnerSchema.shape.positionId.parse(
						winner.positionId,
					),
					candidateId: ElectionWinnerSchema.shape.candidateId.parse(
						winner.candidateId,
					),
				})),
				rounds: result.rounds.map((round) => ({
					...round,
					tallies: round.tallies.map((tally) => ({
						...tally,
						positionId: ElectionRoundTallySchema.shape.positionId.parse(
							tally.positionId,
						),
						candidateId: ElectionRoundTallySchema.shape.candidateId.parse(
							tally.candidateId,
						),
					})),
					elliminated: round.eliminated.map((elim) => ({
						...elim,
						positionId: ElectionRoundEliminatedSchema.shape.positionId.parse(
							elim.positionId,
						),
						candidateId: ElectionRoundEliminatedSchema.shape.candidateId.parse(
							elim.candidateId,
						),
					})),
				})),
			})),
		},
		200,
	);
});
