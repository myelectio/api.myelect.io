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
import { ClubIdSchema } from "../schemas";

const RequestQuerySchema = z.object({
	clubId: ClubIdSchema.exactOptional(),
});

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: z.array(ElectionSchema),
	error: z.never(),
});

const route = createRoute({
	operationId: "getElections",
	summary: "Get elections",
	description:
		"Returns all elections for clubs the authenticated user is a member of.",
	tags: ["elections"],
	method: "get",
	path: "/",
	middleware: [databaseMiddleware, authMiddleware, requireAuth] as const,
	request: {
		query: RequestQuerySchema,
	},
	responses: {
		200: {
			description: "Elections listed.",
			content: {
				"application/json": {
					schema: Response200JSONSchema,
				},
			},
		},
	},
});

export default defineOpenAPIRoute<typeof route, DatabaseEnv & RequireAuthEnv>({
	route,
	handler: async (c) => {
		const { clubId } = c.req.valid("query");

		const prisma = c.get("prisma");
		const user = c.get("user");

		const elections = await prisma.election.findMany({
			where: {
				club: {
					...(clubId !== undefined && { id: clubId }),
					memberships: {
						some: { userId: user.id },
					},
				},
			},
		});
		return c.json(
			{
				success: true,
				data: elections.map((election) => ({
					...election,
					id: ElectionSchema.shape.id.parse(election.id),
					clubId: ElectionSchema.shape.clubId.parse(election.clubId),
				})),
			},
			200,
		);
	},
});
