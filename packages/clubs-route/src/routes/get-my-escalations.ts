import type { RequireAuthEnv } from "@api.myelect.io/auth-middleware";
import {
	ClubSchema,
	type DatabaseEnv,
	EscalationRequestSchema,
	UserSchema,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

const EscalationRequestWithClubSchema = EscalationRequestSchema.extend({
	club: ClubSchema,
	resolvedBy: UserSchema.nullish(),
});

const route = createRoute({
	operationId: "getMyEscalations",
	summary: "Get my escalation requests",
	description: "Returns the authenticated user's own escalation requests.",
	tags: ["clubs"],
	method: "get",
	path: "/me",
	responses: {
		200: {
			description: "Escalation requests listed.",
			content: {
				"application/json": {
					schema: z.array(EscalationRequestWithClubSchema),
				},
			},
		},
	},
});

const getMyEscalations = new OpenAPIHono<DatabaseEnv & RequireAuthEnv>();
getMyEscalations.openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const user = c.get("user");

	const requests = await prisma.escalationRequest.findMany({
		where: { studentId: user.id },
		include: { club: true, resolvedBy: true },
		orderBy: { createdAt: "desc" },
	});

	return c.json(requests);
});

export default getMyEscalations;
