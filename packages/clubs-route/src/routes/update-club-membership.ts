import {
	authMiddleware,
	type RequireAuthEnv,
	requireAuth,
} from "@api.myelect.io/auth-middleware";
import {
	type DatabaseEnv,
	databaseMiddleware,
	Prisma,
} from "@api.myelect.io/database-middleware";
import { ClubMembershipSchema } from "@api.myelect.io/database-middleware/schemas";
import { createRoute, defineOpenAPIRoute, z } from "@hono/zod-openapi";
import { ClubIdSchema, UserIdSchema } from "../schemas";

const RequestJSONSchema = ClubMembershipSchema.omit({
	clubId: true,
	userId: true,
}).partial();

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: ClubMembershipSchema,
});

const Response400JSONSchema = z.object({
	success: z.literal(false),
	error: z.object({
		message: z.string(),
	}),
});

const route = createRoute({
	operationId: "updateClubMembership",
	summary: "Update club membership",
	description: "Updates a member's role.",
	tags: ["clubs"],
	method: "patch",
	path: "/{clubId}/members/{userId}",
	middleware: [databaseMiddleware, authMiddleware, requireAuth] as const,
	request: {
		params: z.object({
			clubId: ClubIdSchema,
			userId: UserIdSchema,
		}),
		body: {
			description: "Membership update parameters",
			content: {
				"application/json": {
					schema: RequestJSONSchema,
				},
			},
		},
	},
	responses: {
		200: {
			description: "Club membership updated.",
			content: {
				"application/json": {
					schema: Response200JSONSchema,
				},
			},
		},
		403: {
			description: "Forbidden. Only super admins can update club memberships.",
			content: {
				"application/json": {
					schema: Response400JSONSchema,
				},
			},
		},
		404: {
			description: "Club membership not found.",
			content: {
				"application/json": {
					schema: Response400JSONSchema,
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
				message: "Only super admins can update club memberships.",
			};
			return c.json({ success: false, error }, 403);
		}

		const body = await c.req.valid("json");

		const prisma = c.get("prisma");
		const updated = await prisma.clubMembership
			.update({
				where: { clubId_userId: c.req.valid("param") },
				data: body,
			})
			.catch((e) =>
				e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025"
					? null
					: Promise.reject(e),
			);
		if (!updated) {
			const error = { message: "Club membership not found." };
			return c.json({ success: false, error }, 404);
		}
		return c.json(
			{
				success: true,
				data: {
					...updated,
					clubId: ClubMembershipSchema.shape.clubId.parse(updated.clubId),
					userId: ClubMembershipSchema.shape.userId.parse(updated.userId),
				},
			},
			200,
		);
	},
});
