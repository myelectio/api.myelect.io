import { authMiddleware, requireAuth } from "@api.myelect.io/auth-middleware";
import {
	type DatabaseEnv,
	databaseMiddleware,
	ElectionStatus,
} from "@api.myelect.io/database-middleware";
import { ElectionSchema } from "@api.myelect.io/database-middleware/schemas";
import { createRoute, defineOpenAPIRoute, z } from "@hono/zod-openapi";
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
	error: z.object({ message: z.string() }),
});

const route = createRoute({
	operationId: "deleteElection",
	summary: "Delete election",
	description: "Deletes a draft election. Blocked once election is published.",
	tags: ["elections"],
	path: "/{electionId}",
	method: "delete",
	middleware: [databaseMiddleware, authMiddleware, requireAuth] as const,
	request: {
		params: RequestParamSchema,
	},
	responses: {
		200: {
			description: "Election deleted.",
			content: {
				"application/json": {
					schema: Response200JSONSchema,
				},
			},
		},
		400: {
			description: "Cannot delete an active or ended election.",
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

export default defineOpenAPIRoute<typeof route, DatabaseEnv>({
	route,
	handler: async (c) => {
		const prisma = c.get("prisma");
		const { electionId } = c.req.valid("param");

		const election = await prisma.election.findUnique({
			where: { id: electionId },
			omit: { id: true },
		});
		if (!election) {
			const error = { message: "Election not found." };
			return c.json({ success: false, error }, 404);
		}

		if (election.status !== ElectionStatus.DRAFT) {
			const error = { message: "Cannot delete a published election." };
			return c.json({ success: false, error }, 400);
		}

		await prisma.$transaction([
			prisma.electionCandidate.deleteMany({
				where: { position: { electionId } },
			}),
			prisma.electionPosition.deleteMany({ where: { electionId } }),
			prisma.election.delete({ where: { id: electionId } }),
		]);
		return c.json(
			{
				success: true,
				data: {
					...election,
					clubId: ElectionSchema.shape.clubId.parse(election.clubId),
				},
			},
			200,
		);
	},
});
