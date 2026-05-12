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
});

const ResponseErrorJSONSchema = z.object({
	success: z.literal(false),
	error: z.object({
		message: z.string(),
	}),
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

	switch (election.status) {
		case ElectionStatus.PENDING: {
			const error = { message: "Election has not started yet" };
			return c.json({ success: false, error }, 400);
		}
		case ElectionStatus.ENDED: {
			const error = { message: "Election has already ended" };
			return c.json({ success: false, error }, 400);
		}
	}

	const data = await prisma.election.update({
		where: { id: electionId },
		data: {
			status: ElectionStatus.ENDED,
			endedAt: new Date(),
		},
	});

	return c.json(
		{
			success: true,
			data: {
				...data,
				id: ElectionSchema.shape.id.parse(data.id),
				clubId: ElectionSchema.shape.clubId.parse(data.clubId),
			},
		},
		200,
	);
});
