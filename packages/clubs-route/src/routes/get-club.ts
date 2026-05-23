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
import { ClubSchema } from "@api.myelect.io/database-middleware/schemas";
import { createRoute, defineOpenAPIRoute, z } from "@hono/zod-openapi";
import { ClubIdSchema } from "../schemas";

const RequestParamSchema = z.object({
	clubId: ClubIdSchema,
});

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: ClubSchema,
});

const Response404JSONSchema = z.object({
	success: z.literal(false),
	error: z.object({
		message: z.string(),
	}),
});

const route = createRoute({
	operationId: "getClub",
	summary: "Get club by ID",
	description: "Returns a single club by ID.",
	tags: ["clubs"],
	method: "get",
	path: "/{clubId}",
	middleware: [databaseMiddleware, authMiddleware, requireAuth] as const,
	request: {
		params: RequestParamSchema,
	},
	responses: {
		200: {
			description: "Club found.",
			content: {
				"application/json": {
					schema: Response200JSONSchema,
				},
			},
		},
		404: {
			description: "Club not found.",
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
		const { clubId } = c.req.valid("param");
		const prisma = c.get("prisma");
		const user = c.get("user");

		const club = await prisma.club.findUnique({
			where: {
				id: clubId,
				...(!user.isSuperAdmin && {
					status: ClubStatus.ACTIVE,
					memberships: {
						some: {
							userId: user.id,
						},
					},
				}),
			},
		});
		if (!club) {
			const error = { message: "Club not found." };
			return c.json({ success: false, error }, 404);
		}
		return c.json(
			{
				success: true,
				data: { ...club, id: ClubSchema.shape.id.parse(club.id) },
			},
			200,
		);
	},
});
