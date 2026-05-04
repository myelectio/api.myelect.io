import {
	type DatabaseEnv,
	ElectionSchema,
	ElectionStatus,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

const ElectionUpdateSchema = z.object({
	title: ElectionSchema.shape.title.exactOptional(),
	description: ElectionSchema.shape.description.exactOptional(),
});

const route = createRoute({
	operationId: "updateElection",
	summary: "Update election",
	description:
		"Updates title or description of a PENDING election. Blocked once election is ACTIVE or ENDED.",
	tags: ["elections"],
	method: "put",
	path: "/{electionId}",
	request: {
		params: z.object({
			electionId: z.coerce.number().int().positive(),
		}),
		body: {
			description: "Election update data",
			content: {
				"application/json": {
					schema: ElectionUpdateSchema,
				},
			},
		},
	},
	responses: {
		200: {
			description: "Election updated.",
			content: {
				"application/json": {
					schema: ElectionSchema,
				},
			},
		},
		400: {
			description: "Invalid request or election state.",
		},
		404: {
			description: "Election not found.",
		},
	},
});

const updateElection = new OpenAPIHono<DatabaseEnv>();
updateElection.openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const { electionId } = c.req.valid("param");
	const body = c.req.valid("json");

	const election = await prisma.election.findUnique({
		where: { id: electionId },
	});
	if (!election) return c.notFound();

	if (election.status !== ElectionStatus.PENDING) {
		return c.json(
			{ error: "Election has already started and cannot be edited" },
			400,
		);
	}

	const updated = await prisma.election.update({
		where: { id: electionId },
		data: body,
	});
	return c.json(updated);
});

export default updateElection;
