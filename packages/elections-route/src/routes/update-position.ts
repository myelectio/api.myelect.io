import {
	type DatabaseEnv,
	ElectionStatus,
} from "@api.myelect.io/database-middleware";
import { ElectionPositionSchema } from "@api.myelect.io/database-middleware/schemas";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { ElectionIdSchema, ElectionPositionIdSchema } from "../schemas";

const RequestParamSchema = z.object({
	electionId: ElectionIdSchema,
	positionId: ElectionPositionIdSchema,
});

const RequestJSONSchema = ElectionPositionSchema.pick({
	title: true,
	winnersCount: true,
	method: true,
}).partial();

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: ElectionPositionSchema.omit({
		id: true,
		electionId: true,
	}),
});

const Response400JSONSchema = z.object({
	success: z.literal(false),
	error: z.object({
		message: z.string(),
	}),
});

const route = createRoute({
	operationId: "updatePosition",
	summary: "Update position",
	description:
		"Updates title, winnersCount, or method of a position. Blocked once election is ACTIVE or ENDED.",
	tags: ["elections"],
	method: "patch",
	path: "/",
	request: {
		params: RequestParamSchema,
		body: {
			description: "Position update data",
			content: {
				"application/json": {
					schema: RequestJSONSchema,
				},
			},
		},
	},
	responses: {
		200: {
			description: "Position updated.",
			content: {
				"application/json": {
					schema: Response200JSONSchema,
				},
			},
		},
		400: {
			description: "Invalid request or election state.",
			content: {
				"application/json": {
					schema: Response400JSONSchema,
				},
			},
		},
		404: {
			description: "Election or position not found.",
			content: {
				"application/json": {
					schema: Response400JSONSchema,
				},
			},
		},
	},
});

export default new OpenAPIHono<DatabaseEnv>().openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const { electionId, positionId } = c.req.valid("param");
	const body = c.req.valid("json");

	const election = await prisma.election.findUnique({
		where: { id: electionId },
	});
	if (!election) {
		const error = { message: "Election not found." };
		return c.json({ success: false, error }, 404);
	}

	if (election.status !== ElectionStatus.PENDING) {
		const error = {
			message: "Cannot update positions of an active or ended election",
		};
		return c.json({ success: false, error }, 400);
	}

	const position = await prisma.electionPosition.findFirst({
		where: { id: positionId, electionId },
	});
	if (!position) {
		const error = { message: "Position not found." };
		return c.json({ success: false, error }, 404);
	}

	const data = await prisma.electionPosition.update({
		where: { id: positionId },
		data: body,
		omit: {
			id: true,
			electionId: true,
		},
	});
	return c.json({ success: true, data }, 200);
});
