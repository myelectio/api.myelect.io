import type { DatabaseEnv } from "@api.myelect.io/database-middleware";
import { ElectionCandidateSchema } from "@api.myelect.io/database-middleware/schemas";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { ElectionIdSchema, ElectionPositionIdSchema } from "../schemas";

const RequestParamSchema = z.object({
	electionId: ElectionIdSchema,
	positionId: ElectionPositionIdSchema,
});

const route = createRoute({
	operationId: "getCandidates",
	summary: "Get candidates",
	description: "Returns all candidates for a position with their user details.",
	tags: ["elections"],
	method: "get",
	path: "/",
	request: {
		params: RequestParamSchema,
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

export default new OpenAPIHono<DatabaseEnv>().openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const { electionId, positionId } = c.req.valid("param");

	const position = await prisma.electionPosition.findFirst({
		where: { id: positionId, electionId },
		include: { candidates: { include: { user: true } } },
	});
	if (!position) return c.notFound();

	return c.json(position.candidates);
});
