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

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: ElectionPositionSchema.omit({
		id: true,
		electionId: true,
	}),
});

const ResponseErrorJSONSchema = z.object({
	success: z.literal(false),
	error: z.object({
		message: z.string(),
	}),
});

const route = createRoute({
	operationId: "deletePosition",
	summary: "Delete position",
	description:
		"Deletes a position and all its candidates. Blocked once election is ACTIVE or ENDED.",
	tags: ["elections"],
	path: "/{electionId}/positions/{positionId}",
	method: "delete",
	middleware: [databaseMiddleware, authMiddleware, requireAuth] as const,
	request: {
		params: RequestParamSchema,
	},
	responses: {
		200: {
			description: "Position deleted.",
			content: {
				"application/json": {
					schema: Response200JSONSchema,
				},
			},
		},
		400: {
			description: "Cannot delete positions of an active or ended election.",
			content: {
				"application/json": {
					schema: ResponseErrorJSONSchema,
				},
			},
		},
		404: {
			description: "Election or position not found.",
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

		const election = await prisma.election.findUnique({
			where: { id: electionId },
			select: {
				status: true,
				positions: {
					where: { id: positionId },
					omit: { id: true, electionId: true },
				},
			},
		});
		if (!election) {
			const error = { message: "Election not found." };
			return c.json({ success: false, error }, 404);
		}
		if (election.status !== ElectionStatus.DRAFT) {
			const error = {
				message: "Cannot delete positions of a published election.",
			};
			return c.json({ success: false, error }, 400);
		}
		const [position] = election.positions;
		if (!position) {
			const error = { message: "Position not found." };
			return c.json({ success: false, error }, 404);
		}

		await prisma.$transaction([
			prisma.electionCandidate.deleteMany({ where: { positionId } }),
			prisma.electionPosition.delete({ where: { id: positionId } }),
		]);

		return c.json(
			{
				success: true,
				data: position,
			},
			200,
		);
	},
});
