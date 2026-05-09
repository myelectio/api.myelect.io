import {
	type DatabaseEnv,
	ElectionStatus,
} from "@api.myelect.io/database-middleware";
import { ElectionSchema } from "@api.myelect.io/database-middleware/schemas";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { ElectionIdSchema } from "../schemas";

const RequestParamSchema = z.object({
	electionId: ElectionIdSchema,
});

const RequestJSONSchema = ElectionSchema.pick({
	title: true,
	description: true,
}).partial();

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: ElectionSchema,
});

const route = createRoute({
	operationId: "updateElection",
	summary: "Update election",
	description:
		"Updates title or description of a PENDING election. Blocked once election is ACTIVE or ENDED.",
	tags: ["elections"],
	method: "patch",
	path: "/",
	request: {
		params: RequestParamSchema,
		body: {
			description: "Election update data",
			content: {
				"application/json": {
					schema: RequestJSONSchema,
				},
			},
		},
	},
	responses: {
		200: {
			description: "Election updated.",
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
			{ message: "Election has already started and cannot be edited" },
			400,
		);
	}

	const data = await prisma.election.update({
		where: { id: electionId },
		data: c.req.valid("json"),
	});
	return c.json({ success: true, data }, 200);
});
