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
import { EscalationRequestIdSchema } from "../schemas";

const RequestParamSchema = z.object({
	escalationRequestId: EscalationRequestIdSchema,
});

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: EscalationRequestSchema.omit({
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
	operationId: "getEscalationRequest",
	summary: "Get escalation request",
	description: "Returns an escalation request.",
	tags: ["escalation-requests"],
	method: "get",
	path: "/escalation-requests/{escalationRequestId}",
	middleware: [databaseMiddleware, authMiddleware, requireAuth] as const,
	request: {
		params: RequestParamSchema,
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
		404: {
			description: "Request not found.",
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
		const { escalationRequestId } = c.req.valid("param");

		const prisma = c.get("prisma");
		const user = c.get("user");

		const request = await prisma.escalationRequest.findUnique({
			where: {
				id: escalationRequestId,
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
		});
		if (!request) {
			const error = { message: "Request not found." };
			return c.json({ success: false, error }, 404);
		}
		return c.json(
			{
				success: true,
				data: {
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
				},
			},
			200,
		);
	},
});
