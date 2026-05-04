import {
	type DatabaseEnv,
	ElectionSchema,
	ElectionStatus,
	notifyElectionStarted,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

const route = createRoute({
	operationId: "startElection",
	summary: "Start election",
	description:
		"Transitions election from PENDING → ACTIVE. Sets startedAt timestamp as audit record. Blocked if election is already ACTIVE or ENDED.",
	tags: ["elections"],
	method: "post",
	path: "/{electionId}/start",
	request: {
		params: z.object({
			electionId: z.coerce.number().int().positive(),
		}),
	},
	responses: {
		200: {
			description: "Election started.",
			content: {
				"application/json": {
					schema: ElectionSchema,
				},
			},
		},
		400: {
			description: "Election has already started.",
		},
		404: {
			description: "Election not found.",
		},
	},
});

const startElection = new OpenAPIHono<DatabaseEnv>();
startElection.openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const { electionId } = c.req.valid("param");

	const election = await prisma.election.findUnique({
		where: { id: electionId },
	});
	if (!election) return c.notFound();

	if (election.status !== ElectionStatus.PENDING) {
		return c.json({ error: "Election has already started" }, 400);
	}

	const updated = await prisma.election.update({
		where: { id: electionId },
		data: {
			status: ElectionStatus.ACTIVE,
			startedAt: new Date(),
		},
	});

	await notifyElectionStarted(
		prisma,
		election.id,
		election.title,
		election.clubId,
	);

	return c.json(updated);
});

export default startElection;
