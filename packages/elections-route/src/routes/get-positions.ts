import type { DatabaseEnv } from "@api.myelect.io/database-middleware";
import {
	ElectionCandidateSchema,
	ElectionPositionSchema,
} from "@api.myelect.io/database-middleware/schemas";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { ElectionIdSchema } from "../schemas";

const RequestParamSchema = z.object({
	electionId: ElectionIdSchema,
});

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: z.array(ElectionPositionSchema),
});

const ResponseErrorJSONSchema = z.object({
	success: z.literal(false),
	error: z.object({
		message: z.string(),
	}),
});

const route = createRoute({
	operationId: "getPositions",
	summary: "Get positions",
	description: "Returns all positions for an election with their candidates.",
	tags: ["elections"],
	method: "get",
	path: "/",
	request: {
		params: RequestParamSchema,
	},
	responses: {
		200: {
			description: "Positions listed.",
			content: {
				"application/json": {
					schema: Response200JSONSchema,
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
		include: {
			positions: {
				include: { candidates: true },
				orderBy: { order: "asc" },
			},
		},
	});
	if (!election) {
		const error = { message: "Election not found." };
		return c.json({ success: false, error }, 404);
	}

	return c.json(
		{
			success: true,
			data: election.positions.map((position) => ({
				...position,
				id: ElectionPositionSchema.shape.id.parse(position.id),
				electionId: ElectionPositionSchema.shape.electionId.parse(
					position.electionId,
				),
				candidates: position.candidates.map((candidate) => ({
					...candidate,
					positionId: ElectionCandidateSchema.shape.positionId.parse(
						candidate.positionId,
					),
					userId: ElectionCandidateSchema.shape.userId.parse(candidate.userId),
				})),
			})),
		},
		200,
	);
});
