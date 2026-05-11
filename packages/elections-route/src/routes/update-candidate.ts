import {
	type DatabaseEnv,
	ElectionStatus,
} from "@api.myelect.io/database-middleware";
import { ElectionCandidateSchema } from "@api.myelect.io/database-middleware/schemas";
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
	error: z.never(),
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
		},
		404: {
			description: "Election, position, or candidate not found.",
		},
	},
});

export default new OpenAPIHono<DatabaseEnv>().openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const { electionId, positionId, userId } = c.req.valid("param");

	const election = await prisma.election.findUnique({
		where: { id: electionId },
	});
	if (!election) return c.notFound();

	if (election.status !== ElectionStatus.PENDING) {
		const error = {
			message: "Cannot update candidates of an active or ended election",
		};
		return c.json({ success: false, error }, 400);
	}

	const candidate = await prisma.electionCandidate.findFirst({
		where: { positionId, userId },
	});
	if (!candidate) return c.notFound();

	const data = await prisma.electionCandidate.update({
		where: { positionId_userId: { positionId, userId } },
		data: c.req.valid("json"),
		include: { user: true },
	});
	return c.json({ success: true, data }, 200);
});
