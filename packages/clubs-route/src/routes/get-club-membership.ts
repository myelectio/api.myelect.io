import {
	authMiddleware,
	type RequireAuthEnv,
	requireAuth,
} from "@api.myelect.io/auth-middleware";
import {
	ClubMembershipRole,
	type DatabaseEnv,
	databaseMiddleware,
} from "@api.myelect.io/database-middleware";
import {
	ClubMembershipSchema,
	UserSchema,
} from "@api.myelect.io/database-middleware/schemas";
import { createRoute, defineOpenAPIRoute, z } from "@hono/zod-openapi";
import { ClubIdSchema, UserIdSchema } from "../schemas";

const RequestParamSchema = z.object({
	clubId: ClubIdSchema,
	userId: UserIdSchema,
});

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: ClubMembershipSchema.omit({ clubId: true, userId: true }).safeExtend({
		user: UserSchema.pick({
			id: true,
			email: true,
			firstName: true,
			lastName: true,
		}),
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
	operationId: "getClubMembership",
	summary: "Get club membership",
	description: "Returns one member of a club with their user details and role.",
	tags: ["clubs"],
	method: "get",
	path: "/{clubId}/members/{userId}",
	middleware: [databaseMiddleware, authMiddleware, requireAuth] as const,
	request: {
		params: RequestParamSchema,
	},
	responses: {
		200: {
			description: "Club membership found.",
			content: {
				"application/json": {
					schema: Response200JSONSchema,
				},
			},
		},
		404: {
			description: "Club membership not found.",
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
		const { clubId, userId } = c.req.valid("param");

		const prisma = c.get("prisma");
		const user = c.get("user");
		if (
			!user.isSuperAdmin ||
			!(await prisma.clubMembership.count({
				where: { clubId, userId: user.id, role: ClubMembershipRole.ADMIN },
				take: 1,
			}))
		) {
			const error = { message: "Club membership not found." };
			return c.json({ success: false, error }, 404);
		}

		const membership = await prisma.clubMembership.findUnique({
			where: { clubId_userId: { clubId, userId } },
			include: {
				user: {
					select: {
						id: true,
						email: true,
						firstName: true,
						lastName: true,
					},
				},
			},
			omit: { clubId: true, userId: true },
		});
		if (!membership) {
			const error = { message: "Club membership not found." };
			return c.json({ success: false, error }, 404);
		}
		return c.json(
			{
				success: true,
				data: {
					...membership,
					user: {
						...membership.user,
						id: UserSchema.shape.id.parse(membership.user.id),
					},
				},
			},
			200,
		);
	},
});
