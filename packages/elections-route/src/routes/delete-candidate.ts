import {
	type DatabaseEnv,
	ElectionCandidateSchema,
	ElectionSchema,
	ElectionStatus,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono } from "@hono/zod-openapi";

const route = createRoute({
	operationId: "deleteCandidate",
	summary: "Delete candidate",
	description:
		"Withdraws a candidate nomination. Blocked once election is ACTIVE or ENDED.",
	tags: ["elections", "candidates"],
	method: "delete",
	path: "/{electionId}/positions/{positionId}/candidates/{userId}",
	request: {
		params: ElectionCandidateSchema.pick({
			positionId: true,
			userId: true,
		}).safeExtend({
			electionId: ElectionSchema.shape.id,
		}),
	},
	responses: {
		200: {
			description: "Candidate withdrawn successfully.",
		},
		400: {
			description: "Candidates can only be withdrawn before election starts.",
		},
		404: {
			description: "Election, position, or candidate not found.",
		},
	},
});

const deleteCandidate = new OpenAPIHono<DatabaseEnv>();
deleteCandidate.openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const { electionId, positionId, userId } = c.req.valid("param");

	const election = await prisma.election.findUnique({
		where: { id: electionId },
	});
	if (!election) return c.notFound();

	if (election.status !== ElectionStatus.PENDING) {
		return c.json(
			{ message: "Candidates can only be withdrawn before election starts" },
			400,
		);
	}

	const candidate = await prisma.electionCandidate.findFirst({
		where: { positionId, userId },
	});
	if (!candidate) return c.notFound();

	await prisma.electionCandidate.delete({
		where: { positionId_userId: { positionId, userId } },
	});
	return c.json({ message: "Candidate withdrawn successfully" });
});

export default deleteCandidate;
