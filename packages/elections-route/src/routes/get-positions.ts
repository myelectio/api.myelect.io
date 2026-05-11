import type { DatabaseEnv } from "@api.myelect.io/database-middleware";
import { ElectionPositionSchema } from "@api.myelect.io/database-middleware/schemas";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { ElectionIdSchema } from "../schemas";

const RequestParamSchema = z.object({
	electionId: ElectionIdSchema,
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
					schema: z.array(ElectionPositionSchema),
				},
			},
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
		include: {
			positions: {
				include: { candidates: true },
				orderBy: { order: "asc" },
			},
		},
	});
	if (!election) return c.notFound();

	return c.json(election.positions);
});
