import {
	type DatabaseEnv,
	ElectionSchema,
	ElectionStatus,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

const route = createRoute({
	operationId: "endElection",
	summary: "End election",
	description:
		"Transitions election from ACTIVE → ENDED. Sets endedAt timestamp as audit record. Triggers result computation via scheduler on next cron cycle. Blocked if election is PENDING or already ENDED.",
	tags: ["elections"],
	method: "post",
	path: "/{electionId}/end",
	request: {
		params: z.object({
			electionId: z.coerce.number().int().positive(),
		}),
	},
	responses: {
		200: {
			description: "Election ended.",
			content: {
				"application/json": {
					schema: ElectionSchema,
				},
			},
		},
		400: {
			description: "Election state error.",
		},
		404: {
			description: "Election not found.",
		},
	},
});

const endElection = new OpenAPIHono<DatabaseEnv>();
endElection.openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const { electionId } = c.req.valid("param");

	const election = await prisma.election.findUnique({
		where: { id: electionId },
	});
	if (!election) return c.notFound();

	if (election.status === ElectionStatus.PENDING) {
		return c.json({ error: "Election has not started yet" }, 400);
	}
	if (election.status === ElectionStatus.ENDED) {
		return c.json({ error: "Election has already ended" }, 400);
	}

	const updated = await prisma.election.update({
		where: { id: electionId },
		data: {
			status: ElectionStatus.ENDED,
			endedAt: new Date(),
		},
	});

	return c.json(updated);
});

export default endElection;
