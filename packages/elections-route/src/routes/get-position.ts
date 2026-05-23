import { authMiddleware, requireAuth } from "@api.myelect.io/auth-middleware";
import {
	type DatabaseEnv,
	databaseMiddleware,
} from "@api.myelect.io/database-middleware";
import { ElectionPositionSchema } from "@api.myelect.io/database-middleware/schemas";
import { createRoute, defineOpenAPIRoute, z } from "@hono/zod-openapi";
import { ElectionIdSchema, ElectionPositionIdSchema } from "../schemas";

const RequestParamSchema = z.object({
	electionId: ElectionIdSchema,
	positionId: ElectionPositionIdSchema,
});

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: ElectionPositionSchema.omit({
		id: true,
		electionId: true,
	}).safeExtend({ _count: z.object({ candidates: z.int() }) }),
});

const ResponseErrorJSONSchema = z.object({
	success: z.literal(false),
	error: z.object({ message: z.string() }),
});

const route = createRoute({
	operationId: "getPosition",
	summary: "Get position",
	description:
		"Returns a single position for an election with their candidates.",
	tags: ["elections"],
	path: "/{electionId}/positions/{positionId}",
	method: "get",
	middleware: [databaseMiddleware, authMiddleware, requireAuth] as const,
	request: {
		params: RequestParamSchema,
	},
	responses: {
		200: {
			description: "Positions listed.",
			content: {
				"application/json": {
					schema: Response200JSONSchema,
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

export default defineOpenAPIRoute<typeof route, DatabaseEnv>({
	route,
	handler: async (c) => {
		const prisma = c.get("prisma");
		const { electionId, positionId } = c.req.valid("param");

		const position = await prisma.electionPosition.findUnique({
			where: { id: positionId, electionId },
			include: {
				_count: {
					select: {
						candidates: true,
					},
				},
			},
			omit: {
				id: true,
				electionId: true,
			},
		});
		if (!position) {
			const error = { message: "Position not found." };
			return c.json({ success: false, error }, 404);
		}

		return c.json({ success: true, data: position }, 200);
	},
});
