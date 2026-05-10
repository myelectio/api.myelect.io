import type { RequireAuthEnv } from "@api.myelect.io/auth-middleware";
import type { DatabaseEnv } from "@api.myelect.io/database-middleware";
import { ClubSchema } from "@api.myelect.io/database-middleware/schemas";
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

const getClubs = new OpenAPIHono<DatabaseEnv & RequireAuthEnv>().openapi(
	route,
	async (c) => {
		const prisma = c.get("prisma");
		const clubs = await prisma.club.findMany({
			where: {
				memberships: {
					some: {
						userId: c.get("user").id,
					},
				},
			},
		});
		return c.json(
			clubs.map((club) => ({
				...club,
				id: ClubSchema.shape.id.parse(club.id),
			})),
		);
	},
);

export default getClubs;
