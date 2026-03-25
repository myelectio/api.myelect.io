import {
	ClubSchema,
	type DatabaseEnv,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

const route = createRoute({
	operationId: "getClubs",
	summary: "Get clubs",
	description: "Returns all clubs.",
	tags: ["clubs"],
	method: "get",
	path: "/",
	responses: {
		200: {
			description: "Clubs listed.",
			content: {
				"application/json": {
					schema: z.array(ClubSchema),
				},
			},
		},
	},
});

const getClubs = new OpenAPIHono<DatabaseEnv>();
getClubs.openapi(route, async (c) => {
	const prisma = c.get("prisma");
	const clubs = await prisma.club.findMany();
	return c.json(clubs);
});

export default getClubs;
