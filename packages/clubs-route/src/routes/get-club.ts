import {
	ClubSchema,
	type DatabaseEnv,
	Prisma,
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

	try {
		const club = await prisma.club.findUniqueOrThrow({
			where: { id: clubId },
		});
		return c.json(club);
	} catch (e) {
		if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025")
			return c.notFound();
		throw e;
	}
});

export default getClub;
