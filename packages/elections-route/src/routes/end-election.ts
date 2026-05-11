import {
	type DatabaseEnv,
	ElectionStatus,
} from "@api.myelect.io/database-middleware";
import { ElectionSchema } from "@api.myelect.io/database-middleware/schemas";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { ElectionIdSchema } from "../schemas";

const RequestParamSchema = z.object({
	electionId: ElectionIdSchema,
});

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: ElectionSchema,
	error: z.never(),
});

const route = createRoute({
	operationId: "endElection",
	summary: "End election",
	description:
		"Transitions election from ACTIVE → ENDED. Sets endedAt timestamp as audit record. Triggers result computation via scheduler on next cron cycle. Blocked if election is PENDING or already ENDED.",
	tags: ["elections"],
	method: "post",
	path: "/",
	request: {
		params: RequestParamSchema,
	},
	responses: {
		200: {
			description: "Election ended.",
			content: {
				"application/json": {
					schema: Response200JSONSchema,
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

export default new OpenAPIHono<DatabaseEnv>().openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const { electionId } = c.req.valid("param");

	const election = await prisma.election.findUnique({
		where: { id: electionId },
	});
	if (!election) return c.notFound();

	switch (election.status) {
		case ElectionStatus.PENDING:
			return c.json({ message: "Election has not started yet" }, 400);
		case ElectionStatus.ENDED:
			return c.json({ message: "Election has already ended" }, 400);
	}

	const data = await prisma.election.update({
		where: { id: electionId },
		data: {
			status: ElectionStatus.ENDED,
			endedAt: new Date(),
		},
	});

	return c.json({ success: true, data }, 200);
});
