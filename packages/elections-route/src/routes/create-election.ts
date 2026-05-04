import {
	type DatabaseEnv,
	ElectionSchema,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono } from "@hono/zod-openapi";
import { ElectionCreateSchema } from "../schemas";

const route = createRoute({
	operationId: "createElection",
	summary: "Create election",
	description: "Creates a new election in PENDING state.",
	tags: ["elections"],
	method: "post",
	path: "/",
	request: {
		body: {
			description: "Election data",
			content: {
				"application/json": {
					schema: ElectionCreateSchema,
				},
			},
		},
	},
	responses: {
		201: {
			description: "Election created.",
			content: {
				"application/json": {
					schema: ElectionSchema,
				},
			},
		},
	},
});

const createElection = new OpenAPIHono<DatabaseEnv>();
createElection.openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const body = c.req.valid("json");

	const election = await prisma.election.create({
		data: body,
	});
	return c.json(election, 201);
});

export default createElection;
