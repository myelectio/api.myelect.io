import {
	type DatabaseEnv,
	ElectionStatus,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { ElectionIdSchema } from "../schemas";

const RequestParamSchema = z.object({
	electionId: ElectionIdSchema,
});

const route = createRoute({
	operationId: "deleteElection",
	summary: "Delete election",
	description:
		"Deletes a PENDING election. Blocked once election is ACTIVE or ENDED.",
	tags: ["elections"],
	method: "delete",
	path: "/",
	request: {
		params: RequestParamSchema,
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

export default new OpenAPIHono<DatabaseEnv>().openapi(route, async (c) => {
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
