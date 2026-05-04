import type { RequireAuthEnv } from "@api.myelect.io/auth-middleware";
import {
	BallotSchema,
	type DatabaseEnv,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

const route = createRoute({
	operationId: "getBallot",
	summary: "Get ballot",
	description:
		"Returns the authenticated user's ballot with all votes for an election.",
	tags: ["elections", "ballots"],
	method: "get",
	path: "/{electionId}/ballots",
	request: {
		params: z.object({
			electionId: z.coerce.number().int().positive(),
		}),
	},
	responses: {
		200: {
			description: "Ballot found.",
			content: {
				"application/json": {
					schema: BallotSchema,
				},
			},
		},
		404: {
			description: "Ballot not found.",
		},
	},
});

const getBallot = new OpenAPIHono<DatabaseEnv & RequireAuthEnv>();
getBallot.openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const user = c.get("user");
	const { electionId } = c.req.valid("param");

	const ballot = await prisma.ballot.findFirst({
		where: { electionId, voterId: user.id },
		include: {
			votes: {
				orderBy: [{ positionId: "asc" }, { preference: "asc" }],
			},
		},
	});

	if (!ballot) return c.notFound();
	return c.json(ballot);
});

export default getBallot;
