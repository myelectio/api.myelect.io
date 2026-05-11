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
import { UserIdSchema } from "../schemas";

const RequestParamSchema = z.object({
	userId: UserIdSchema,
});

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: UserSchema.omit({ isSuperAdmin: true }).safeExtend({
		clubMemberships: z.array(
			ClubMembershipSchema.omit({
				clubId: true,
				userId: true,
			}).safeExtend({
				club: ClubSchema,
			}),
		),
	}),
	error: z.never(),
});

const Response404JSONSchema = z.object({
	success: z.literal(false),
	data: z.never(),
	error: z.object({
		message: z.string(),
	}),
});

const route = createRoute({
	operationId: "getUser",
	summary: "Get user",
	description: "Returns a single user.",
	tags: ["users"],
	method: "get",
	path: "/users/{userId}",
	middleware: [
		databaseMiddleware,
		authMiddleware,
		requireAuth,
		requireSuperAdmin,
	] as const,
	request: {
		params: RequestParamSchema,
	},
	responses: {
		200: {
			description: "Users listed.",
			content: {
				"application/json": {
					schema: Response200JSONSchema,
				},
			},
		},
		404: {
			description: "User not found.",
			content: {
				"application/json": {
					schema: Response404JSONSchema,
				},
			},
		},
	},
});

export default defineOpenAPIRoute<typeof route, DatabaseEnv>({
	route,
	handler: async (c) => {
		const { userId } = c.req.valid("param");
		const prisma = c.get("prisma");
		const user = await prisma.user.findUnique({
			where: { id: userId },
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
		if (!user) {
			const error = { message: "User not found." };
			return c.json({ success: false, error }, 404);
		}

		return c.json(
			{
				success: true,
				data: {
					...user,
					id: UserSchema.shape.id.parse(user.id),
					clubMemberships: user.clubMemberships.map((clubMembership) => ({
						...clubMembership,
						club: {
							...clubMembership.club,
							id: ClubSchema.shape.id.parse(clubMembership.club.id),
						},
					})),
				},
			},
			200,
		);
	},
});
