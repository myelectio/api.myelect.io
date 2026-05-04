import {
	type DatabaseEnv,
	ElectionSchema,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

const route = createRoute({
	operationId: "getElectionById",
	summary: "Get election by ID",
	description: "Returns a single election with its derived status field.",
	tags: ["elections"],
	method: "get",
	path: "/{electionId}",
	request: {
		params: z.object({
			electionId: z.coerce.number().int().positive(),
		}),
	},
	responses: {
		200: {
			description: "Election found.",
			content: {
				"application/json": {
					schema: ElectionSchema,
				},
			},
		},
		404: {
			description: "Election not found.",
		},
	},
});

const getElection = new OpenAPIHono<DatabaseEnv>();
getElection.openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const { electionId } = c.req.valid("param");

	const election = await prisma.election.findUnique({
		where: { id: electionId },
	});
	if (!election) return c.notFound();

	return c.json({
		...election,
		status: election.status,
	});
});

export default getElection;
