import type { RequireAuthEnv } from "@api.myelect.io/auth-middleware";
import { requireSuperAdmin } from "@api.myelect.io/auth-middleware";
import {
	ClubSchema,
	type DatabaseEnv,
	EscalationRequestSchema,
	EscalationStatus,
	UserSchema,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

const EscalationRequestWithRelationsSchema = EscalationRequestSchema.extend({
	student: UserSchema,
	club: ClubSchema,
	resolvedBy: UserSchema.nullish(),
});

const route = createRoute({
	operationId: "getEscalations",
	summary: "Get escalation requests",
	description: "Superadmin only — returns all escalation requests.",
	tags: ["clubs"],
	method: "get",
	path: "/",
	middleware: [requireSuperAdmin] as const,
	request: {
		query: z.object({
			status: z
				.enum([
					EscalationStatus.PENDING,
					EscalationStatus.APPROVED,
					EscalationStatus.REJECTED,
				])
				.optional(),
		}),
	},
	responses: {
		200: {
			description: "Escalation requests listed.",
			content: {
				"application/json": {
					schema: z.array(EscalationRequestWithRelationsSchema),
				},
			},
		},
	},
});

const getEscalations = new OpenAPIHono<DatabaseEnv & RequireAuthEnv>();
getEscalations.openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const status = c.req.query("status") as EscalationStatus | undefined;

	const requests = await prisma.escalationRequest.findMany({
		where: {
			...(status && { status }),
		},
		include: {
			student: true,
			club: true,
			resolvedBy: true,
		},
		orderBy: { createdAt: "desc" },
	});

	return c.json(requests);
});

export default getEscalations;
