import {
	ClubStatus,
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
		400: {
			description: "Election is not active.",
		},
	},
});

const createElection = new OpenAPIHono<DatabaseEnv>();
createElection.openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const body = c.req.valid("json");

	const club = await prisma.club.findUnique({
		where: { id: body.clubId },
	});
	if (!club) return c.notFound();

	if (club.status === ClubStatus.INACTIVE) {
		return c.json(
			{ message: "Cannot create elections for an inactive club" },
			400,
		);
	}

	const election = await prisma.election.create({
		data: body,
	});
	return c.json(election, 201);
});

export default createElection;
