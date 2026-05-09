import type { RequireAuthEnv } from "@api.myelect.io/auth-middleware";
import type { DatabaseEnv } from "@api.myelect.io/database-middleware";
import {
	ClubSchema,
	EscalationRequestSchema,
	UserSchema,
} from "@api.myelect.io/database-middleware/schemas";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

const EscalationRequestWithRelationsSchema = EscalationRequestSchema.omit({
	userId: true,
	clubId: true,
	resolvedById: true,
}).extend({
	user: UserSchema.exactOptional(),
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
	request: {
		query: z.object({
			status: EscalationRequestSchema.shape.status.unwrap().exactOptional(),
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

const getEscalations = new OpenAPIHono<DatabaseEnv & RequireAuthEnv>().openapi(
	route,
	async (c) => {
		const prisma = c.get("prisma");
		const user = c.get("user");

		const requests = await prisma.escalationRequest.findMany({
			where: { userId: user.id },
			include: { club: true, user: user.isSuperAdmin, resolvedBy: true },
			omit: { clubId: true, userId: true, resolvedById: true },
			orderBy: { createdAt: "desc" },
		});

		return c.json(
			requests.map((request) => ({
				...request,
				club: {
					...request.club,
					id: ClubSchema.shape.id.parse(request.club.id),
				},
				user: {
					...request.user,
					id: UserSchema.shape.id.parse(request.user.id),
				},
				resolvedBy: request.resolvedBy && {
					...request.resolvedBy,
					id: UserSchema.shape.id.parse(request.resolvedBy.id),
				},
			})),
			200,
		);
	},
);

export default getEscalations;
