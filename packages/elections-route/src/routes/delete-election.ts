import {
	type DatabaseEnv,
	ElectionSchema,
	ElectionStatus,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

const route = createRoute({
	operationId: "deleteElection",
	summary: "Delete election",
	description:
		"Deletes a PENDING election. Blocked once election is ACTIVE or ENDED.",
	tags: ["elections"],
	method: "delete",
	path: "/{electionId}",
	request: {
		params: z.object({
			electionId: ElectionSchema.shape.id,
		}),
	},
	responses: {
		200: {
			description: "Election deleted.",
		},
		400: {
			description: "Cannot delete an active or ended election.",
		},
		404: {
			description: "Election not found.",
		},
	},
});

const deleteElection = new OpenAPIHono<DatabaseEnv>();
deleteElection.openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const { electionId } = c.req.valid("param");

	const election = await prisma.election.findUnique({
		where: { id: electionId },
	});
	if (!election) return c.notFound();

	if (election.status !== ElectionStatus.PENDING) {
		return c.json(
			{ message: "Cannot delete an active or ended election" },
			400,
		);
	}

	await prisma.election.delete({ where: { id: electionId } });
	return c.json({ message: "Election deleted" });
});

export default deleteElection;
