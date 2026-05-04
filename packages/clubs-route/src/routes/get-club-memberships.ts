import {
	ClubMembershipSchema,
	ClubSchema,
	type DatabaseEnv,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

const route = createRoute({
	operationId: "getClubMemberships",
	summary: "Get club memberships",
	description:
		"Returns all members of a club with their user details and role.",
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
			description: "Club memberships listed.",
			content: {
				"application/json": {
					schema: z.array(ClubMembershipSchema),
				},
			},
		},
	},
});

const getClubMemberships = new OpenAPIHono<DatabaseEnv>();
getClubMemberships.openapi(route, async (c) => {
	const { clubId } = c.req.valid("param");
	const prisma = c.get("prisma");

	const clubMemberships = await prisma.clubMembership.findMany({
		where: { clubId },
		include: { student: true },
		orderBy: { role: "asc" },
	});

	return c.json(clubMemberships);
});

export default getClubMemberships;
