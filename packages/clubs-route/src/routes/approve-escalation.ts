import type { RequireAuthEnv } from "@api.myelect.io/auth-middleware";
import { requireSuperAdmin } from "@api.myelect.io/auth-middleware";
import {
	ClubSchema,
	type DatabaseEnv,
	EscalationRequestSchema,
	EscalationStatus,
	MembershipRole,
	notifyEscalationResolved,
	Prisma,
	UserSchema,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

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
	path: "/:requestId/approve",
	request: {
		params: z.object({
			requestId: EscalationRequestSchema.shape.id,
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

const approveEscalation = new OpenAPIHono<DatabaseEnv & RequireAuthEnv>();
approveEscalation.use(requireSuperAdmin);
approveEscalation.openapi(route, async (c) => {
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
					clubId_studentId: {
						clubId: request.clubId,
						studentId: request.studentId,
					},
				},
				data: { role: MembershipRole.ADMIN },
			}),
		]);

		await notifyEscalationResolved(
			prisma,
			updated.id,
			updated.studentId,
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
