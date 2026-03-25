import {
	ClubSchema,
	type DatabaseEnv,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

const route = createRoute({
	operationId: "getClub",
	summary: "Get club by ID",
	description: "Returns a single club by ID.",
	tags: ["clubs"],
	method: "get",
	path: "/",
	request: {
		params: z.object({
			clubId: ClubSchema.shape.id,
		}),
	},
	responses: {
		200: {
			description: "Club found.",
			content: {
				"application/json": {
					schema: ClubSchema,
				},
			},
		},
		404: {
			description: "Club not found.",
		},
	},
});

const getClub = new OpenAPIHono<DatabaseEnv>();
getClub.openapi(route, async (c) => {
	const { clubId } = c.req.valid("param");
	const prisma = c.get("prisma");

	const club = await prisma.club.findUnique({
		where: { id: clubId },
	});
	if (!club) return c.notFound();

	return c.json(club);
});

export default getClub;
