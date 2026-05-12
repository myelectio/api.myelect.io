import {
	type DatabaseEnv,
	ElectionStatus,
} from "@api.myelect.io/database-middleware";
import {
	ElectionCandidateSchema,
	UserSchema,
} from "@api.myelect.io/database-middleware/schemas";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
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
	data: ElectionCandidateSchema,
});

const ResponseErrorJSONSchema = z.object({
	success: z.literal(false),
	error: z.object({
		message: z.string(),
	}),
});

const route = createRoute({
	operationId: "updateCandidate",
	summary: "Update candidate",
	description:
		"Updates a candidate's manifesto. Blocked once election is ACTIVE or ENDED.",
	tags: ["elections"],
	method: "patch",
	path: "/",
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

export default new OpenAPIHono<DatabaseEnv>().openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const { electionId, positionId, userId } = c.req.valid("param");

	const election = await prisma.election.findUnique({
		where: { id: electionId },
	});
	if (!election) {
		const error = { message: "Election not found." };
		return c.json({ success: false, error }, 404);
	}

	if (election.status !== ElectionStatus.PENDING) {
		const error = {
			message: "Cannot update candidates of an active or ended election",
		};
		return c.json({ success: false, error }, 400);
	}

	const candidate = await prisma.electionCandidate.findFirst({
		where: { positionId, userId },
	});
	if (!candidate) {
		const error = { message: "Candidate not found." };
		return c.json({ success: false, error }, 404);
	}

	const data = await prisma.electionCandidate.update({
		where: { positionId_userId: { positionId, userId } },
		data: c.req.valid("json"),
		include: { user: true },
	});
	return c.json(
		{
			success: true,
			data: {
				...data,
				positionId: ElectionCandidateSchema.shape.positionId.parse(
					data.positionId,
				),
				userId: ElectionCandidateSchema.shape.userId.parse(data.userId),
				user: {
					...data.user,
					id: UserSchema.shape.id.parse(data.user.id),
				},
			},
		},
		200,
	);
});
