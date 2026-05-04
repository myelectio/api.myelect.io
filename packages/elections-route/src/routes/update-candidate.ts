import {
	type DatabaseEnv,
	ElectionCandidateSchema,
	ElectionSchema,
	ElectionStatus,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono } from "@hono/zod-openapi";
import { ElectionCandidateUpdateSchema } from "../schemas";

const route = createRoute({
	operationId: "updateCandidate",
	summary: "Update candidate",
	description:
		"Updates a candidate's manifesto. Blocked once election is ACTIVE or ENDED.",
	tags: ["elections", "candidates"],
	method: "patch",
	path: "/{electionId}/positions/{positionId}/candidates/{userId}",
	request: {
		params: ElectionCandidateSchema.pick({
			positionId: true,
			userId: true,
		}).safeExtend({
			electionId: ElectionSchema.shape.id,
		}),
		body: {
			description: "Candidate update data",
			content: {
				"application/json": {
					schema: ElectionCandidateUpdateSchema,
				},
			},
		},
	},
	responses: {
		200: {
			description: "Candidate updated.",
			content: {
				"application/json": {
					schema: ElectionCandidateSchema,
				},
			},
		},
		400: {
			description: "Invalid request or election state.",
		},
		404: {
			description: "Election, position, or candidate not found.",
		},
	},
});

const updateCandidate = new OpenAPIHono<DatabaseEnv>();
updateCandidate.openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const { electionId, positionId, userId } = c.req.valid("param");
	const body = c.req.valid("json");

	const election = await prisma.election.findUnique({
		where: { id: electionId },
	});
	if (!election) return c.notFound();

	if (election.status !== ElectionStatus.PENDING) {
		return c.json(
			{ message: "Cannot update candidates of an active or ended election" },
			400,
		);
	}

	const candidate = await prisma.electionCandidate.findFirst({
		where: { positionId, userId },
	});
	if (!candidate) return c.notFound();

	const updated = await prisma.electionCandidate.update({
		where: { positionId_userId: { positionId, userId } },
		data: { manifesto: body.manifesto },
		include: { user: true },
	});
	return c.json(updated);
});

export default updateCandidate;
