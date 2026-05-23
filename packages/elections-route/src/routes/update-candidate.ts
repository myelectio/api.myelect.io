import { authMiddleware, requireAuth } from "@api.myelect.io/auth-middleware";
import {
	type DatabaseEnv,
	databaseMiddleware,
	ElectionStatus,
	Prisma,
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

const RequestJSONSchema = ElectionCandidateSchema.omit({
	positionId: true,
	userId: true,
}).partial();

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: ElectionCandidateSchema.omit({
		positionId: true,
		userId: true,
	}).safeExtend({ user: UserSchema.pick({ firstName: true, lastName: true }) }),
});

const ResponseErrorJSONSchema = z.object({
	success: z.literal(false),
	error: z.object({ message: z.string() }),
});

const route = createRoute({
	operationId: "updateCandidate",
	summary: "Update candidate",
	description:
		"Updates a candidate's manifesto. Blocked once election is ACTIVE or ENDED.",
	tags: ["elections"],
	path: "/{electionId}/positions/{positionId}/candidates/{userId}",
	method: "patch",
	middleware: [databaseMiddleware, authMiddleware, requireAuth] as const,
	request: {
		params: RequestParamSchema,
		body: {
			description: "Candidate update data",
			content: {
				"application/json": {
					schema: RequestJSONSchema,
				},
			},
		},
	},
	responses: {
		200: {
			description: "Candidate updated.",
			content: {
				"application/json": {
					schema: Response200JSONSchema,
				},
			},
		},
		400: {
			description: "Invalid request or election state.",
			content: {
				"application/json": {
					schema: ResponseErrorJSONSchema,
				},
			},
		},
		404: {
			description: "Election, position, or candidate not found.",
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

		const election = await prisma.election.findUnique({
			where: { id: electionId },
			select: { status: true },
		});
		if (!election) {
			const error = { message: "Election not found." };
			return c.json({ success: false, error }, 404);
		}
		if (election.status !== ElectionStatus.DRAFT) {
			const error = {
				message: "Cannot update candidates of a published election.",
			};
			return c.json({ success: false, error }, 400);
		}

		const candidate = await prisma.electionCandidate
			.update({
				where: {
					positionId_userId: { positionId, userId },
					position: { electionId },
				},
				data: c.req.valid("json"),
				include: { user: { select: { firstName: true, lastName: true } } },
				omit: { positionId: true, userId: true },
			})
			.catch((e) =>
				e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025"
					? null
					: Promise.reject(e),
			);
		if (!candidate) {
			const error = { message: "Candidate not found." };
			return c.json({ success: false, error }, 404);
		}

		return c.json({ success: true, data: candidate }, 200);
	},
});
