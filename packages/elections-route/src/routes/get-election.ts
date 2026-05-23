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
	data: ElectionSchema.omit({ id: true }).safeExtend({
		canCastVote: z.boolean(),
	}),
});

const Response404JSONSchema = z.object({
	success: z.literal(false),
	error: z.object({ message: z.string() }),
});

const route = createRoute({
	operationId: "getElection",
	summary: "Get election",
	description: "Returns a single election with its derived status field.",
	tags: ["elections"],
	path: "/{electionId}",
	method: "get",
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
			include: {
				_count: {
					select: {
						attendances: {
							where: { userId: user.id, confirmedAt: { not: null } },
						},
					},
				},
			},
			omit: { id: true },
		});
		if (!election) {
			const error = { message: "Election not found." };
			return c.json({ success: false, error }, 404);
		}

		const { _count, ...data } = election;
		return c.json(
			{
				success: true,
				data: {
					...data,
					clubId: ElectionSchema.shape.clubId.parse(election.clubId),
					canCastVote: !_count.attendances,
				},
			},
			200,
		);
	},
});
