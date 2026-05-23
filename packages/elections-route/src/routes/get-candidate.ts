import { authMiddleware, requireAuth } from "@api.myelect.io/auth-middleware";
import {
	type DatabaseEnv,
	databaseMiddleware,
} from "@api.myelect.io/database-middleware";
import {
	ElectionCandidateSchema,
	UserSchema,
} from "@api.myelect.io/database-middleware/schemas";
import { createRoute, defineOpenAPIRoute, z } from "@hono/zod-openapi";
import {
	ElectionIdSchema,
	ElectionPositionIdSchema,
	UserIdSchema,
} from "../schemas";

const RequestParamSchema = z.object({
	electionId: ElectionIdSchema,
	positionId: ElectionPositionIdSchema,
	userId: UserIdSchema,
});

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: ElectionCandidateSchema.omit({
		positionId: true,
		userId: true,
	}).safeExtend({
		user: UserSchema.pick({ firstName: true, lastName: true }),
	}),
});

const ResponseErrorJSONSchema = z.object({
	success: z.literal(false),
	error: z.object({ message: z.string() }),
});

const route = createRoute({
	operationId: "getCandidates",
	summary: "Get candidates",
	description: "Returns all candidates for a position with their user details.",
	tags: ["elections"],
	path: "/{electionId}/positions/{positionId}/candidates/{userId}",
	method: "get",
	middleware: [databaseMiddleware, authMiddleware, requireAuth] as const,
	request: {
		params: RequestParamSchema,
	},
	responses: {
		200: {
			description: "Candidates listed.",
			content: {
				"application/json": {
					schema: Response200JSONSchema,
				},
			},
		},
		404: {
			description: "Position not found.",
			content: {
				"application/json": {
					schema: ResponseErrorJSONSchema,
				},
			},
		},
	},
});

export default defineOpenAPIRoute<typeof route, DatabaseEnv>({
	route,
	handler: async (c) => {
		const prisma = c.get("prisma");
		const { electionId, positionId, userId } = c.req.valid("param");

		const candidate = await prisma.electionCandidate.findUnique({
			where: {
				positionId_userId: { positionId, userId },
				position: { electionId },
			},
			include: {
				user: {
					select: { firstName: true, lastName: true },
				},
			},
			omit: { positionId: true, userId: true },
		});
		if (!candidate) {
			const error = { message: "Candidate not found." };
			return c.json({ success: false, error }, 404);
		}

		return c.json({ success: true, data: candidate }, 200);
	},
});
