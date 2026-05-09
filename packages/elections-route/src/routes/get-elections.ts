import type { RequireAuthEnv } from "@api.myelect.io/auth-middleware";
import type { DatabaseEnv } from "@api.myelect.io/database-middleware";
import { ElectionSchema } from "@api.myelect.io/database-middleware/schemas";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

const route = createRoute({
	operationId: "getElections",
	summary: "Get elections",
	description:
		"Returns all elections for clubs the authenticated user is a member of.",
	tags: ["elections"],
	method: "get",
	path: "/",
	responses: {
		200: {
			description: "Elections listed.",
			content: {
				"application/json": {
					schema: z.array(ElectionSchema),
				},
			},
		},
	},
});

export default new OpenAPIHono<DatabaseEnv & RequireAuthEnv>().openapi(
	route,
	async (c) => {
		const prisma = c.get("prisma");
		const user = c.get("user");

		const elections = await prisma.election.findMany({
			where: {
				club: {
					memberships: {
						some: { userId: user.id },
					},
				},
			},
		});

		return c.json(
			elections.map((election) => ({
				...election,
				id: ElectionSchema.shape.id.parse(election.id),
				clubId: ElectionSchema.shape.clubId.parse(election.clubId),
			})),
		);
	},
);
