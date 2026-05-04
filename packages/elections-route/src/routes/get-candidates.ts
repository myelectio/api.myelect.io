import {
	type DatabaseEnv,
	ElectionCandidateSchema,
	ElectionSchema,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

const route = createRoute({
	operationId: "getCandidates",
	summary: "Get candidates",
	description: "Returns all candidates for a position with their user details.",
	tags: ["elections", "candidates"],
	method: "get",
	path: "/{electionId}/positions/{positionId}/candidates",
	request: {
		params: ElectionCandidateSchema.pick({ positionId: true }).safeExtend({
			electionId: ElectionSchema.shape.id,
		}),
	},
	responses: {
		200: {
			description: "Candidates listed.",
			content: {
				"application/json": {
					schema: z.array(ElectionCandidateSchema),
				},
			},
		},
		404: {
			description: "Position not found.",
		},
	},
});

const getCandidates = new OpenAPIHono<DatabaseEnv>();
getCandidates.openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const { electionId, positionId } = c.req.valid("param");

	const position = await prisma.electionPosition.findFirst({
		where: { id: positionId, electionId },
		include: { candidates: { include: { user: true } } },
	});
	if (!position) return c.notFound();

	return c.json(position.candidates);
});

export default getCandidates;
