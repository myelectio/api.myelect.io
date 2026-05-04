import type { RequireAuthEnv } from "@api.myelect.io/auth-middleware";
import {
	ClubSchema,
	type DatabaseEnv,
	EscalationRequestSchema,
	EscalationStatus,
	MembershipRole,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

const EscalationRequestCreateSchema = z.object({
	reason: z.string().min(1),
});

const EscalationRequestWithClubSchema = EscalationRequestSchema.extend({
	club: ClubSchema,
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
		params: z.object({
			clubId: ClubSchema.shape.id,
		}),
		body: {
			description: "Escalation request parameters",
			content: {
				"application/json": {
					schema: EscalationRequestCreateSchema,
				},
			},
		},
	},
	responses: {
		201: {
			description: "Escalation request created.",
			content: {
				"application/json": {
					schema: EscalationRequestWithClubSchema,
				},
			},
		},
		403: {
			description: "User is not a member of this club.",
		},
		409: {
			description: "User is already an admin or has a pending request.",
		},
	},
});

const createEscalation = new OpenAPIHono<DatabaseEnv & RequireAuthEnv>();
createEscalation.openapi(route, async (c) => {
	const { clubId } = c.req.valid("param");
	const prisma = c.get("prisma");
	const user = c.get("user");

	const body = await c.req.valid("json");

	// Must be a club member to request escalation
	const membership = await prisma.clubMembership.findUnique({
		where: {
			clubId_studentId: {
				clubId,
				studentId: user.id,
			},
		},
	});
	if (!membership) {
		return c.json({ message: "You are not a member of this club" }, 403);
	}

	// Already an admin — no need to escalate
	if (membership.role === MembershipRole.ADMIN) {
		return c.json({ message: "You are already an admin of this club" }, 409);
	}

	// Block duplicate pending requests
	const existing = await prisma.escalationRequest.findUnique({
		where: {
			studentId_clubId: {
				studentId: user.id,
				clubId,
			},
		},
	});
	if (existing?.status === EscalationStatus.PENDING) {
		return c.json(
			{
				message: "You already have a pending escalation request for this club",
			},
			409,
		);
	}

	const request = await prisma.escalationRequest.create({
		data: {
			studentId: user.id,
			clubId,
			reason: body.reason,
			status: EscalationStatus.PENDING,
		},
		include: { club: true },
	});

	return c.json(request, 201);
});

export default createEscalation;
