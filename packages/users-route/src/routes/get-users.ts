import {
	authMiddleware,
	type RequireAuthEnv,
	requireAuth,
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

const Response403JSONSchema = z.object({
	success: z.literal(false),
	error: z.object({
		message: z.string(),
	}),
});

const route = createRoute({
	operationId: "getUsers",
	summary: "Get users",
	description: "Returns all users.",
	tags: ["users"],
	method: "get",
	path: "/users",
	middleware: [databaseMiddleware, authMiddleware, requireAuth] as const,
	responses: {
		200: {
			description: "Users listed.",
			content: {
				"application/json": {
					schema: Response200JSONSchema,
				},
			},
		},
		403: {
			description: "Forbidden.",
			content: {
				"application/json": {
					schema: Response403JSONSchema,
				},
			},
		},
	},
});

export default defineOpenAPIRoute<typeof route, DatabaseEnv & RequireAuthEnv>({
	route,
	handler: async (c) => {
		const user = c.get("user");
		if (!user.isSuperAdmin) {
			const error = {
				message: "Access only available to super administrator.",
			};
			return c.json({ success: false, error }, 403);
		}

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
