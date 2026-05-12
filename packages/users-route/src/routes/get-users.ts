import {
	authMiddleware,
	requireAuth,
	requireSuperAdmin,
} from "@api.myelect.io/auth-middleware";
import {
	type DatabaseEnv,
	databaseMiddleware,
} from "@api.myelect.io/database-middleware";
import {
	ClubMembershipSchema,
	ClubSchema,
	UserSchema,
} from "@api.myelect.io/database-middleware/schemas";
import { createRoute, defineOpenAPIRoute, z } from "@hono/zod-openapi";

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: z.array(
		UserSchema.omit({ isSuperAdmin: true }).safeExtend({
			clubMemberships: z.array(
				ClubMembershipSchema.omit({
					clubId: true,
					userId: true,
				}).safeExtend({
					club: ClubSchema,
				}),
			),
		}),
	),
});

const route = createRoute({
	operationId: "getUsers",
	summary: "Get users",
	description: "Returns all users.",
	tags: ["users"],
	method: "get",
	path: "/users",
	middleware: [
		databaseMiddleware,
		authMiddleware,
		requireAuth,
		requireSuperAdmin,
	] as const,
	responses: {
		200: {
			description: "Users listed.",
			content: {
				"application/json": {
					schema: Response200JSONSchema,
				},
			},
		},
	},
});

export default defineOpenAPIRoute<typeof route, DatabaseEnv>({
	route,
	handler: async (c) => {
		const prisma = c.get("prisma");
		const users = await prisma.user.findMany({
			include: {
				clubMemberships: {
					include: {
						club: true,
					},
					omit: {
						clubId: true,
						userId: true,
					},
				},
			},
			omit: { isSuperAdmin: true },
		});
		return c.json(
			{
				success: true,
				data: users.map((user) => ({
					...user,
					id: UserSchema.shape.id.parse(user.id),
					clubMemberships: user.clubMemberships.map((clubMembership) => ({
						...clubMembership,
						club: {
							...clubMembership.club,
							id: ClubSchema.shape.id.parse(clubMembership.club.id),
						},
					})),
				})),
			},
			200,
		);
	},
});
