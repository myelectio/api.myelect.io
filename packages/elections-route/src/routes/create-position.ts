import {
	type DatabaseEnv,
	ElectionPositionSchema,
	ElectionSchema,
	ElectionStatus,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { ElectionPositionCreateSchema } from "../schemas";

const route = createRoute({
	operationId: "createPosition",
	summary: "Create position",
	description:
		"Creates a new position for a PENDING election. Blocked once election is ACTIVE or ENDED.",
	tags: ["elections", "positions"],
	method: "post",
	path: "/{electionId}/positions",
	request: {
		params: z.object({
			electionId: ElectionSchema.shape.id,
		}),
		body: {
			description: "Position data",
			content: {
				"application/json": {
					schema: ElectionPositionCreateSchema,
				},
			},
		},
	},
	responses: {
		201: {
			description: "Position created.",
			content: {
				"application/json": {
					schema: ElectionPositionSchema,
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

const createPosition = new OpenAPIHono<DatabaseEnv>();
createPosition.openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const { electionId } = c.req.valid("param");
	const body = c.req.valid("json");

	const election = await prisma.election.findUnique({
		where: { id: electionId },
	});
	if (!election) return c.notFound();

	if (election.status !== ElectionStatus.PENDING) {
		return c.json(
			{ message: "Cannot add positions to an active or ended election" },
			400,
		);
	}

	const position = await prisma.electionPosition.create({
		data: { electionId, ...body },
	});
	return c.json(position, 201);
});

export default createPosition;
