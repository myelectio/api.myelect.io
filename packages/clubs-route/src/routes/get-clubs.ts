import {
	authMiddleware,
	type RequireAuthEnv,
	requireAuth,
} from "@api.myelect.io/auth-middleware";
import {
	ClubStatus,
	type DatabaseEnv,
	databaseMiddleware,
} from "@api.myelect.io/database-middleware";
import {
	ClubMembershipRoleSchema,
	ClubSchema,
} from "@api.myelect.io/database-middleware/schemas";
import { createRoute, defineOpenAPIRoute, z } from "@hono/zod-openapi";

const RequestQuerySchema = z.object({
	as: ClubMembershipRoleSchema.exactOptional(),
});

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: z.array(ClubSchema),
});

const route = createRoute({
	operationId: "getClubs",
	summary: "Get clubs",
	description: "Returns all clubs.",
	tags: ["clubs"],
	method: "get",
	path: "/",
	middleware: [databaseMiddleware, authMiddleware, requireAuth] as const,
	request: {
		query: RequestQuerySchema,
	},
	responses: {
		200: {
			description: "Clubs listed.",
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
		const { as } = c.req.valid("query");

		const user = c.get("user");
		const prisma = c.get("prisma");
		const clubs = await prisma.club.findMany({
			where: as
				? {
						status: ClubStatus.ACTIVE,
						memberships: {
							some: {
								userId: c.get("user").id,
								role: as,
							},
						},
					}
				: {
						...(!user.isSuperAdmin && {
							status: ClubStatus.ACTIVE,
							memberships: {
								some: {
									userId: c.get("user").id,
								},
							},
						}),
					},
		});
		return c.json(
			{
				success: true,
				data: clubs.map((club) => ({
					...club,
					id: ClubSchema.shape.id.parse(club.id),
				})),
			},
			200,
		);
	},
});
