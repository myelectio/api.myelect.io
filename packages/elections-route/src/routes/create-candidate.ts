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
import { ElectionIdSchema, ElectionPositionIdSchema } from "../schemas";

const RequestParamSchema = z.object({
	positionId: ElectionPositionIdSchema,
	electionId: ElectionIdSchema,
});

const RequestJSONSchema = ElectionCandidateSchema.omit({
	positionId: true,
});

const Response201JSONSchema = z.object({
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
	operationId: "createCandidate",
	summary: "Create candidate",
	description:
		"Nominates a club member as a candidate for a position. Nominee must be a club member. Blocked once election is ACTIVE or ENDED.",
	tags: ["elections"],
	path: "/{electionId}/positions/{positionId}/candidates",
	method: "post",
	middleware: [databaseMiddleware, authMiddleware, requireAuth] as const,
	request: {
		params: RequestParamSchema,
		body: {
			description: "Candidate data",
			content: {
				"application/json": {
					schema: RequestJSONSchema,
				},
			},
		},
	},
	responses: {
		201: {
			description: "Candidate created.",
			content: {
				"application/json": {
					schema: Response201JSONSchema,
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
		403: {
			description: "Nominee must be a member of the club.",
			content: {
				"application/json": {
					schema: ResponseErrorJSONSchema,
				},
			},
		},
		404: {
			description: "Election or position not found.",
			content: {
				"application/json": {
					schema: ResponseErrorJSONSchema,
				},
			},
		},
		409: {
			description: "User is already a candidate for this position.",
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
		const { electionId, positionId } = c.req.valid("param");
		const body = c.req.valid("json");

		const election = await prisma.election.findUnique({
			where: { id: electionId },
			select: {
				clubId: true,
				status: true,
				club: {
					select: {
						_count: {
							select: { memberships: { where: { userId: body.userId } } },
						},
					},
				},
				_count: { select: { positions: { where: { id: positionId } } } },
			},
		});
		if (!election) {
			const error = { message: "Election not found." };
			return c.json({ success: false, error }, 404);
		}
		if (election.status !== ElectionStatus.DRAFT) {
			const error = {
				message: "Cannot add candidates to a published election.",
			};
			return c.json({ success: false, error }, 400);
		}
		if (!election._count.positions) {
			const error = { message: "Position not found." };
			return c.json({ success: false, error }, 404);
		}
		if (!election.club._count.memberships) {
			const error = { message: "Nominee must be a member of the club" };
			return c.json({ success: false, error }, 403);
		}

		const candidate = await prisma.electionCandidate
			.create({
				data: {
					...body,
					positionId,
				},
				include: { user: { select: { firstName: true, lastName: true } } },
				omit: { positionId: true, userId: true },
			})
			.catch((e) =>
				e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002"
					? null
					: Promise.reject(e),
			);
		if (!candidate) {
			const error = {
				message: "User is already a candidate for this position",
			};
			return c.json({ success: false, error }, 409);
		}

		return c.json({ success: true, data: candidate }, 201);
	},
});
