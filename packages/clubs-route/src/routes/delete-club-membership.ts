import { authMiddleware, requireAuth } from "@api.myelect.io/auth-middleware";
import {
	type DatabaseEnv,
	databaseMiddleware,
	Prisma,
} from "@api.myelect.io/database-middleware";
import { ClubMembershipSchema } from "@api.myelect.io/database-middleware/schemas";
import { createRoute, defineOpenAPIRoute, z } from "@hono/zod-openapi";
import { ClubIdSchema, UserIdSchema } from "../schemas";

const RequestParamSchema = z.object({
	clubId: ClubIdSchema,
	userId: UserIdSchema,
});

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
	operationId: "deleteClubMembership",
	summary: "Delete club membership",
	description: "Deletes a member's role.",
	tags: ["clubs"],
	method: "delete",
	path: "/{clubId}/members/{userId}",
	middleware: [databaseMiddleware, authMiddleware, requireAuth] as const,
	request: {
		params: RequestParamSchema,
	},
	responses: {
		200: {
			description: "Club membership deleted.",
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
					schema: Response400JSONSchema,
				},
			},
		},
	},
});

export default defineOpenAPIRoute<typeof route, DatabaseEnv>({
	route,
	handler: async (c) => {
		const { clubId, userId } = c.req.valid("param");
		const prisma = c.get("prisma");

		const membership = await prisma.clubMembership
			.delete({
				where: { clubId_userId: { clubId, userId } },
			})
			.catch((e) =>
				e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025"
					? null
					: Promise.reject(e),
			);
		if (!membership) {
			const error = { message: "Club membership not found" };
			return c.json({ success: false, error }, 404);
		}
		return c.json(
			{
				success: true,
				data: {
					...membership,
					clubId: ClubMembershipSchema.shape.clubId.parse(membership.clubId),
					userId: ClubMembershipSchema.shape.userId.parse(membership.userId),
				},
			},
			200,
		);
	},
});
