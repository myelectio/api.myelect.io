import type { RequireAuthEnv } from "@api.myelect.io/auth-middleware";
import {
	ClubMembershipRole,
	type DatabaseEnv,
	EscalationStatus,
} from "@api.myelect.io/database-middleware";
import {
	ClubSchema,
	EscalationRequestSchema,
} from "@api.myelect.io/database-middleware/schemas";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { ClubIdSchema } from "../schemas";

const RequestParamSchema = z.object({
	clubId: ClubIdSchema,
});

const RequestJSONSchema = EscalationRequestSchema.omit({
	id: true,
	createdAt: true,
	updatedAt: true,
	userId: true,
	clubId: true,
	status: true,
	resolvedAt: true,
	resolvedById: true,
});

const Response201JSONSchema = z.object({
	success: z.literal(true),
	data: EscalationRequestSchema.omit({
		userId: true,
		clubId: true,
	}).extend({
		club: ClubSchema,
	}),
});

const ResponseErrorJSONSchema = z.object({
	success: z.literal(false),
	error: z.object({
		message: z.string(),
	}),
});

const route = createRoute({
	operationId: "createEscalation",
	summary: "Create escalation request",
	description:
		"Authenticated user submits a request to become admin of a club.",
	tags: ["clubs"],
	method: "post",
	path: "/",
	request: {
		params: RequestParamSchema,
		body: {
			description: "Escalation request parameters",
			content: {
				"application/json": {
					schema: RequestJSONSchema,
				},
			},
		},
	},
	responses: {
		201: {
			description: "Escalation request created.",
			content: {
				"application/json": {
					schema: Response201JSONSchema,
				},
			},
		},
		403: {
			description: "User is not a member of this club.",
			content: {
				"application/json": {
					schema: ResponseErrorJSONSchema,
				},
			},
		},
		409: {
			description: "User is already an admin or has a pending request.",
			content: {
				"application/json": {
					schema: ResponseErrorJSONSchema,
				},
			},
		},
	},
});

const createEscalation = new OpenAPIHono<
	DatabaseEnv & RequireAuthEnv
>().openapi(route, async (c) => {
	const { clubId } = c.req.valid("param");

	const prisma = c.get("prisma");
	const user = c.get("user");

	const membership = await prisma.clubMembership.findUnique({
		where: {
			clubId_userId: {
				clubId,
				userId: user.id,
			},
		},
	});
	if (!membership) {
		const error = { message: "You are not a member of this club" };
		return c.json({ success: false, error }, 403);
	}

	if (membership.role === ClubMembershipRole.ADMIN) {
		const error = { message: "You are already an admin of this club" };
		return c.json({ success: false, error }, 409);
	}

	const hasPending = await prisma.escalationRequest
		.count({
			where: {
				userId: user.id,
				clubId,
				status: EscalationStatus.PENDING,
			},
			take: 1,
		})
		.then((count) => !!count);
	if (hasPending) {
		const error = {
			message: "You already have a pending escalation request for this club",
		};
		return c.json({ success: false, error }, 409);
	}

	const request = await prisma.escalationRequest.create({
		data: {
			...c.req.valid("json"),
			userId: user.id,
			clubId,
			status: EscalationStatus.PENDING,
		},
		include: { club: true },
		omit: { clubId: true, userId: true },
	});

	return c.json(
		{
			success: true,
			data: {
				...request,
				id: EscalationRequestSchema.shape.id.parse(request.id),
				club: {
					...request.club,
					id: ClubSchema.shape.id.parse(request.club.id),
				},
			},
		},
		201,
	);
});

export default createEscalation;
