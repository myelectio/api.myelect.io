import {
	type DatabaseEnv,
	ElectionPositionSchema,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

const route = createRoute({
	operationId: "getPositions",
	summary: "Get positions",
	description: "Returns all positions for an election with their candidates.",
	tags: ["elections", "positions"],
	method: "get",
	path: "/{electionId}/positions",
	request: {
		params: z.object({
			electionId: z.coerce.number().int().positive(),
		}),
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

const getPositions = new OpenAPIHono<DatabaseEnv>();
getPositions.openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const { electionId } = c.req.valid("param");

	const election = await prisma.election.findUnique({
		where: { id: electionId },
		include: {
			positions: {
				include: { candidates: true },
			},
		},
	});
	if (!election) return c.notFound();

	return c.json(election.positions);
});

export default getPositions;
