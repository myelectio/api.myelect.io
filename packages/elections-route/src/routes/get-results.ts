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

const Response200JSONSchema = z.array(
	ElectionResultSchema.safeExtend({
		winners: z.array(ElectionWinnerSchema),
		rounds: z.array(
			ElectionRoundSchema.safeExtend({
				tallies: z.array(ElectionRoundTallySchema),
				elliminated: z.array(ElectionRoundEliminatedSchema),
			}),
		),
	}),
);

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
		},
		400: {
			description: "Results are not available until election ends.",
		},
		404: {
			description: "Election not found.",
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

	return c.json(results, 200);
});
