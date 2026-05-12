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

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: ElectionSchema.omit({ id: true }),
});

const ResponseErrorJSONSchema = z.object({
	success: z.literal(false),
	error: z.object({
		message: z.string(),
	}),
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
					schema: Response200JSONSchema,
				},
			},
		},
		400: {
			description: "Election has already started.",
			content: {
				"application/json": {
					schema: ResponseErrorJSONSchema,
				},
			},
		},
		404: {
			description: "Election not found.",
			content: {
				"application/json": {
					schema: ResponseErrorJSONSchema,
				},
			},
		},
	},
});

export default new OpenAPIHono<DatabaseEnv>().openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const { electionId } = c.req.valid("param");

	const election = await prisma.election.findUnique({
		where: { id: electionId },
	});
	if (!election) {
		const error = { message: "Election not found." };
		return c.json({ success: false, error }, 404);
	}

	if (election.status !== ElectionStatus.PENDING) {
		const error = { message: "Election has already started" };
		return c.json({ success: false, error }, 400);
	}

	const updated = await prisma.election.update({
		where: { id: electionId },
		data: {
			status: ElectionStatus.ACTIVE,
			startedAt: new Date(),
		},
		omit: { id: true },
	});

	const notificationService = c.get("notificationService");
	c.executionCtx.waitUntil(
		notificationService.notifyElectionStarted(
			election.id,
			election.title,
			election.clubId,
		),
	);

	return c.json(
		{
			success: true,
			data: {
				...updated,
				clubId: ElectionSchema.shape.clubId.parse(updated.clubId),
			},
		},
		200,
	);
});
