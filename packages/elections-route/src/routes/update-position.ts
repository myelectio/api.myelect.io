import { authMiddleware, requireAuth } from "@api.myelect.io/auth-middleware";
import {
	type DatabaseEnv,
	databaseMiddleware,
	ElectionStatus,
} from "@api.myelect.io/database-middleware";
import { ElectionPositionSchema } from "@api.myelect.io/database-middleware/schemas";
import { createRoute, defineOpenAPIRoute, z } from "@hono/zod-openapi";
import { ElectionIdSchema, ElectionPositionIdSchema } from "../schemas";

const RequestParamSchema = z.object({
	electionId: ElectionIdSchema,
	positionId: ElectionPositionIdSchema,
});

const RequestJSONSchema = ElectionPositionSchema.omit({
	id: true,
	electionId: true,
	order: true,
}).partial();

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: ElectionPositionSchema.omit({ id: true, electionId: true }),
});

const Response400JSONSchema = z.object({
	success: z.literal(false),
	error: z.object({ message: z.string() }),
});

const route = createRoute({
	operationId: "updatePosition",
	summary: "Update position",
	description:
		"Updates title, winnersCount, or method of a position. Blocked once election is ACTIVE or ENDED.",
	tags: ["elections"],
	path: "/{electionId}/positions/{positionId}",
	method: "patch",
	middleware: [databaseMiddleware, authMiddleware, requireAuth] as const,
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

export default defineOpenAPIRoute<typeof route, DatabaseEnv>({
	route,
	handler: async (c) => {
		const prisma = c.get("prisma");
		const { electionId, positionId } = c.req.valid("param");
		const body = c.req.valid("json");

		const election = await prisma.election.findUnique({
			where: { id: electionId },
			select: {
				status: true,
				_count: {
					select: {
						positions: {
							where: { id: positionId },
						},
					},
				},
			},
		});
		if (!election) {
			const error = { message: "Election not found." };
			return c.json({ success: false, error }, 404);
		}
		if (election.status !== ElectionStatus.DRAFT) {
			const error = {
				message: "Cannot update positions of a published election.",
			};
			return c.json({ success: false, error }, 400);
		}
		if (!election._count.positions) {
			const error = { message: "Position not found." };
			return c.json({ success: false, error }, 404);
		}

		const position = await prisma.electionPosition.update({
			where: { id: positionId },
			data: body,
			omit: {
				id: true,
				electionId: true,
			},
		});

		return c.json({ success: true, data: position }, 200);
	},
});
