import {
	authMiddleware,
	type RequireAuthEnv,
	requireAuth,
} from "@api.myelect.io/auth-middleware";
import {
	type DatabaseEnv,
	databaseMiddleware,
} from "@api.myelect.io/database-middleware";
import { ElectionSchema } from "@api.myelect.io/database-middleware/schemas";
import { createRoute, defineOpenAPIRoute, z } from "@hono/zod-openapi";
import { ElectionIdSchema } from "../schemas";

const RequestParamSchema = z.object({
	electionId: ElectionIdSchema,
});

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: ElectionSchema.safeExtend({ canCastVote: z.boolean() }),
});

const Response404JSONSchema = z.object({
	success: z.literal(false),
	error: z.object({
		message: z.string(),
	}),
});

const route = createRoute({
	operationId: "getElection",
	summary: "Get election",
	description: "Returns a single election with its derived status field.",
	tags: ["elections"],
	method: "get",
	path: "/{electionId}",
	middleware: [databaseMiddleware, authMiddleware, requireAuth] as const,
	request: {
		params: RequestParamSchema,
	},
	responses: {
		200: {
			description: "Election found.",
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
					schema: Response404JSONSchema,
				},
			},
		},
	},
});

export default defineOpenAPIRoute<typeof route, DatabaseEnv & RequireAuthEnv>({
	route,
	handler: async (c) => {
		const { electionId } = c.req.valid("param");

		const prisma = c.get("prisma");
		const user = c.get("user");

		const election = await prisma.election.findUnique({
			where: {
				id: electionId,
				club: { memberships: { some: { userId: user.id } } },
			},
		});
		if (!election) {
			const error = { message: "Election not found." };
			return c.json({ success: false, error }, 404);
		}

		const hasAttandance = await prisma.electionAttendance
			.count({
				where: { userId: user.id, electionId, confirmedAt: { not: null } },
				take: 1,
			})
			.then(Boolean);

		return c.json(
			{
				success: true,
				data: {
					...election,
					id: ElectionSchema.shape.id.parse(election.id),
					clubId: ElectionSchema.shape.clubId.parse(election.clubId),
					canCastVote: !hasAttandance,
				},
			},
			200,
		);
	},
});
