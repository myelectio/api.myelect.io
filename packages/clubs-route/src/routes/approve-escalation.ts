import type { RequireAuthEnv } from "@api.myelect.io/auth-middleware";
import { requireSuperAdmin } from "@api.myelect.io/auth-middleware";
import {
	ClubMembershipRole,
	type DatabaseEnv,
	EscalationStatus,
	notifyEscalationResolved,
	Prisma,
} from "@api.myelect.io/database-middleware";
import {
	ClubSchema,
	EscalationRequestSchema,
	UserSchema,
} from "@api.myelect.io/database-middleware/schemas";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { EscalationRequestIdSchema } from "../schemas";

const EscalationRequestWithRelationsSchema = EscalationRequestSchema.extend({
	student: UserSchema,
	club: ClubSchema,
	resolvedBy: UserSchema.nullish(),
});

const route = createRoute({
	operationId: "approveEscalation",
	summary: "Approve escalation request",
	description: "Superadmin approves a pending escalation request.",
	tags: ["clubs"],
	method: "post",
	path: "/",
	middleware: [requireSuperAdmin] as const,
	request: {
		params: z.object({
			requestId: EscalationRequestIdSchema,
		}),
	},
	responses: {
		200: {
			description: "Escalation request approved.",
			content: {
				"application/json": {
					schema: EscalationRequestWithRelationsSchema,
				},
			},
		},
		404: {
			description: "Escalation request not found.",
		},
		409: {
			description: "Request has already been resolved.",
		},
	},
});

const approveEscalation = new OpenAPIHono<
	DatabaseEnv & RequireAuthEnv
>().openapi(route, async (c) => {
	const { requestId } = c.req.valid("param");
	const prisma = c.get("prisma");
	const user = c.get("user");

	try {
		const request = await prisma.escalationRequest.findUniqueOrThrow({
			where: { id: requestId },
		});

		if (request.status !== EscalationStatus.PENDING) {
			return c.json({ message: "Request has already been resolved" }, 409);
		}

		const [updated] = await prisma.$transaction([
			prisma.escalationRequest.update({
				where: { id: requestId },
				data: {
					status: EscalationStatus.APPROVED,
					resolvedById: user.id,
					resolvedAt: new Date(),
				},
				include: { student: true, club: true },
			}),
			prisma.clubMembership.update({
				where: {
					clubId_userId: request,
				},
				data: { role: ClubMembershipRole.ADMIN },
			}),
		]);

		await notifyEscalationResolved(
			prisma,
			updated.id,
			updated.userId,
			updated.club.name,
			true,
		);

		return c.json(updated);
	} catch (e) {
		if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025")
			return c.notFound();
		throw e;
	}
});

export default approveEscalation;
