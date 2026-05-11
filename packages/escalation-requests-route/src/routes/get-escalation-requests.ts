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
	ClubSchema,
	EscalationRequestSchema,
	UserSchema,
} from "@api.myelect.io/database-middleware/schemas";
import { createRoute, defineOpenAPIRoute, z } from "@hono/zod-openapi";

const RequestQuerySchema = z.object({
	clubId: ClubSchema.shape.id.exactOptional(),
	status: EscalationRequestSchema.shape.status.unwrap().exactOptional(),
});

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: z.array(
		EscalationRequestSchema.omit({
			clubId: true,
			userId: true,
			resolvedById: true,
		}).extend({
			club: ClubSchema,
			user: UserSchema.exactOptional(),
			resolvedBy: UserSchema.pick({
				email: true,
				firstName: true,
				lastName: true,
			}).nullable(),
		}),
	),
	error: z.never(),
});

const route = createRoute({
	operationId: "getEscalationRequests",
	summary: "Get escalation requests",
	description: "Returns all escalation requests.",
	tags: ["escalation-requests"],
	method: "get",
	path: "/escalation-requests",
	middleware: [databaseMiddleware, authMiddleware, requireAuth] as const,
	request: {
		query: RequestQuerySchema,
	},
	responses: {
		200: {
			description: "Escalation requests listed.",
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
		const prisma = c.get("prisma");
		const user = c.get("user");

		const requests = await prisma.escalationRequest.findMany({
			where: {
				...c.req.valid("query"),
				...(!user.isSuperAdmin && { userId: user.id }),
			},
			include: {
				club: true,
				resolvedBy: {
					select: { email: true, firstName: true, lastName: true },
				},
				user: user.isSuperAdmin,
			},
			omit: { clubId: true, userId: true, resolvedById: true },
			orderBy: { createdAt: "desc" },
		});
		return c.json(
			{
				success: true,
				data: requests.map((request) => ({
					...request,
					club: {
						...request.club,
						id: ClubSchema.shape.id.parse(request.club.id),
					},
					...(request.user && {
						user: {
							...request.user,
							id: UserSchema.shape.id.parse(request.user.id),
						},
					}),
				})),
			},
			200,
		);
	},
});
