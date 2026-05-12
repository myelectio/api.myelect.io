import {
	authMiddleware,
	type RequireAuthEnv,
	requireAuth,
} from "@api.myelect.io/auth-middleware";
import {
	ClubMembershipRole,
	type DatabaseEnv,
	databaseMiddleware,
	EscalationStatus,
} from "@api.myelect.io/database-middleware";
import {
	ClubSchema,
	EscalationRequestSchema,
	UserSchema,
} from "@api.myelect.io/database-middleware/schemas";
import {
	type NotificationEnv,
	notificationMiddleware,
} from "@api.myelect.io/notification-middleware";
import { createRoute, defineOpenAPIRoute, z } from "@hono/zod-openapi";
import { EscalationRequestIdSchema } from "../schemas";

const RequestParamSchema = z.object({
	escalationRequestId: EscalationRequestIdSchema,
});

const RequestJSONSchema = EscalationRequestSchema.pick({ reason: true })
	.extend({
		status: EscalationRequestSchema.shape.status.unwrap(),
	})
	.partial();

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: EscalationRequestSchema,
});

const Response400JSONSchema = z.object({
	success: z.literal(false),
	error: z.object({
		message: z.string(),
	}),
});

const route = createRoute({
	operationId: "updateEscalationRequest",
	summary: "Update escalation request",
	description: "TODO",
	tags: ["escalation-requests"],
	method: "patch",
	path: "/escalation-requests/{escalationRequestId}",
	middleware: [
		databaseMiddleware,
		authMiddleware,
		requireAuth,
		notificationMiddleware,
	] as const,
	request: {
		params: RequestParamSchema,
		body: {
			description: "Fields to update",
			content: {
				"application/json": {
					schema: RequestJSONSchema,
				},
			},
		},
	},
	responses: {
		200: {
			description: "Escalation request updated.",
			content: {
				"application/json": {
					schema: Response200JSONSchema,
				},
			},
		},
		403: {
			description: "User is not a superadmin.",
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

export default defineOpenAPIRoute<
	typeof route,
	DatabaseEnv & RequireAuthEnv & NotificationEnv
>({
	route,
	handler: async (c) => {
		const { escalationRequestId } = c.req.valid("param");
		const body = c.req.valid("json");

		const prisma = c.get("prisma");
		const user = c.get("user");

		const request = await prisma.escalationRequest.findUnique({
			where: { id: escalationRequestId },
			select: { userId: true, status: true },
		});
		if (!request) {
			const error = { message: "Escalation request not found." };
			return c.json({ success: false, error }, 404);
		}
		if (request.status !== EscalationStatus.PENDING) {
			const error = { message: "Request has already been resolved." };
			return c.json({ success: false, error }, 409);
		}
		if (body.reason !== undefined && request.userId !== user.id) {
			const error = {
				message: "Request reason can only be edited by the requesting user.",
			};
			return c.json({ success: false, error }, 403);
		}
		if (body.status !== undefined && !user.isSuperAdmin) {
			const error = {
				message: "Request status can only be edited by superadmins.",
			};
			return c.json({ success: false, error }, 403);
		}
		const updatedRequest = await prisma.escalationRequest.update({
			where: { id: escalationRequestId },
			data: {
				...body,
				...(body.status !== EscalationStatus.PENDING && {
					resolvedById: user.id,
					resolvedAt: new Date(),
				}),
			},
			include: { club: true },
		});
		if (body.status === EscalationStatus.APPROVED)
			c.executionCtx.waitUntil(
				prisma.clubMembership.update({
					where: { clubId_userId: updatedRequest },
					data: {
						role: ClubMembershipRole.ADMIN,
					},
				}),
			);
		if (body.status !== EscalationStatus.PENDING) {
			const notificationService = c.get("notificationService");
			c.executionCtx.waitUntil(
				notificationService.notifyEscalationResolved(
					updatedRequest.id,
					updatedRequest.userId,
					updatedRequest.club,
					body.status === EscalationStatus.APPROVED,
				),
			);
		}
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
