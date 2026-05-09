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
					schema: ElectionCandidateSchema,
				},
			},
		},
		400: {
			description: "Invalid request or election state.",
		},
		403: {
			description: "Nominee must be a member of the club.",
		},
		409: {
			description: "User is already a candidate for this position.",
		},
		404: {
			description: "Election or position not found.",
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
	if (!election) return c.notFound();
	if (election.status !== ElectionStatus.PENDING) {
		return c.json(
			{ message: "Candidates can only be registered during pending state" },
			400,
		);
	}

	const position = await prisma.electionPosition.findFirst({
		where: { id: positionId, electionId },
	});
	if (!position) return c.notFound();

	const membership = await prisma.clubMembership.findFirst({
		where: { clubId: election.clubId, studentId: body.userId },
	});
	if (!membership) {
		return c.json({ message: "Nominee must be a member of the club" }, 403);
	}

	const existing = await prisma.electionCandidate.findFirst({
		where: { positionId, userId: body.userId },
	});
	if (existing) {
		return c.json(
			{ message: "User is already a candidate for this position" },
			409,
		);
	}

	const candidate = await prisma.electionCandidate.create({
		data: {
			positionId,
			userId: body.userId,
			manifesto: body.manifesto,
		},
		include: { user: true },
	});
	return c.json(candidate, 201);
});
