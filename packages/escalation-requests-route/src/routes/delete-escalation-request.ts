import {
	authMiddleware,
	type RequireAuthEnv,
	requireAuth,
} from "@api.myelect.io/auth-middleware";
import {
	type DatabaseEnv,
	databaseMiddleware,
	EscalationStatus,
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
	data: EscalationRequestSchema,
	error: z.never(),
});

const Response400JSONSchema = z.object({
	success: z.literal(false),
	data: z.never(),
	error: z.object({
		message: z.string(),
	}),
});

const route = createRoute({
	operationId: "deleteEscalationRequest",
	summary: "Delete escalation request",
	description: "TODO",
	tags: ["escalation-requests"],
	method: "delete",
	path: "/escalation-requests/{escalationRequestId}",
	middleware: [databaseMiddleware, authMiddleware, requireAuth] as const,
	request: {
		params: RequestParamSchema,
	},
	responses: {
		200: {
			description: "Escalation request delete.",
			content: {
				"application/json": {
					schema: Response200JSONSchema,
				},
			},
		},
		403: {
			description: "User is not the request owner.",
			content: {
				"application/json": {
					schema: Response400JSONSchema,
				},
			},
		},
		404: {
			description: "Escalation request not found.",
			content: {
				"application/json": {
					schema: Response400JSONSchema,
				},
			},
		},
		409: {
			description: "Request has already been resolved.",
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
		const { escalationRequestId } = c.req.valid("param");

		const prisma = c.get("prisma");
		const user = c.get("user");

		const request = await prisma.escalationRequest.findUnique({
			where: { id: escalationRequestId },
			select: { userId: true, status: true },
		});
		if (!request || request.userId !== user.id) {
			const error = { message: "Escalation request not found." };
			return c.json({ success: false, error }, 404);
		}
		if (request.status !== EscalationStatus.PENDING) {
			const error = { message: "Request has already been resolved." };
			return c.json({ success: false, error }, 409);
		}
		const updatedRequest = await prisma.escalationRequest.delete({
			where: { id: escalationRequestId },
		});
		return c.json(
			{
				success: true,
				data: {
					...updatedRequest,
					clubId: ClubSchema.shape.id.parse(updatedRequest.clubId),
					userId: UserSchema.shape.id.parse(updatedRequest.userId),
				},
			},
			200,
		);
	},
});
