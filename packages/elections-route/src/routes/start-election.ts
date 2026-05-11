import {
	type DatabaseEnv,
	ElectionStatus,
} from "@api.myelect.io/database-middleware";
import { ElectionSchema } from "@api.myelect.io/database-middleware/schemas";
import { notificationMiddleware } from "@api.myelect.io/notification-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { ElectionIdSchema } from "../schemas";

const RequestParamSchema = z.object({
	electionId: ElectionIdSchema,
});

const route = createRoute({
	operationId: "startElection",
	summary: "Start election",
	description:
		"Transitions election from PENDING → ACTIVE. Sets startedAt timestamp as audit record. Blocked if election is already ACTIVE or ENDED.",
	tags: ["elections"],
	method: "post",
	path: "/",
	middleware: [notificationMiddleware] as const,
	request: {
		params: RequestParamSchema,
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

export default new OpenAPIHono<DatabaseEnv>().openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const { electionId } = c.req.valid("param");

	const election = await prisma.election.findUnique({
		where: { id: electionId },
	});
	if (!election) return c.notFound();

	if (election.status !== ElectionStatus.PENDING) {
		return c.json({ message: "Election has already started" }, 400);
	}

	const updated = await prisma.election.update({
		where: { id: electionId },
		data: {
			status: ElectionStatus.ACTIVE,
			startedAt: new Date(),
		},
	});

	const notificationService = c.get("notificationService");
	c.executionCtx.waitUntil(
		notificationService.notifyElectionStarted(
			election.id,
			election.title,
			election.clubId,
		),
	);

	return c.json(updated);
});
