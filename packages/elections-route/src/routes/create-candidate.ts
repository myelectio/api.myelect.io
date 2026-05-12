import {
	type DatabaseEnv,
	ElectionStatus,
} from "@api.myelect.io/database-middleware";
import { ElectionCandidateSchema } from "@api.myelect.io/database-middleware/schemas";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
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
	data: ElectionCandidateSchema,
});

const ResponseErrorJSONSchema = z.object({
	success: z.literal(false),
	error: z.object({
		message: z.string(),
	}),
});

const route = createRoute({
	operationId: "createCandidate",
	summary: "Create candidate",
	description:
		"Nominates a club member as a candidate for a position. Nominee must be a club member. Blocked once election is ACTIVE or ENDED.",
	tags: ["elections"],
	method: "post",
	path: "/",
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

export default new OpenAPIHono<DatabaseEnv>().openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const { electionId, positionId } = c.req.valid("param");
	const body = c.req.valid("json");

	const election = await prisma.election.findUnique({
		where: { id: electionId },
		select: { clubId: true, status: true },
	});
	if (!election) {
		const error = { message: "Election not found." };
		return c.json({ success: false, error }, 404);
	}
	if (election.status !== ElectionStatus.PENDING) {
		const error = {
			message: "Candidates can only be registered during pending state",
		};
		return c.json({ success: false, error }, 400);
	}

	const position = await prisma.electionPosition.findFirst({
		where: { id: positionId, electionId },
	});
	if (!position) {
		const error = { message: "Position not found." };
		return c.json({ success: false, error }, 404);
	}

	const membership = await prisma.clubMembership.findFirst({
		where: { clubId: election.clubId, userId: body.userId },
	});
	if (!membership) {
		const error = { message: "Nominee must be a member of the club" };
		return c.json({ success: false, error }, 403);
	}

	const existing = await prisma.electionCandidate.findFirst({
		where: { positionId, userId: body.userId },
	});
	if (existing) {
		const error = { message: "User is already a candidate for this position" };
		return c.json({ success: false, error }, 409);
	}

	const candidate = await prisma.electionCandidate.create({
		data: {
			positionId,
			userId: body.userId,
			manifesto: body.manifesto,
		},
		include: { user: true },
	});
	return c.json(
		{
			success: true,
			data: {
				...candidate,
				positionId: ElectionCandidateSchema.shape.positionId.parse(
					candidate.positionId,
				),
				userId: ElectionCandidateSchema.shape.userId.parse(candidate.userId),
			},
		},
		201,
	);
});
