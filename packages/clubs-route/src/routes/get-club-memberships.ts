import type { DatabaseEnv } from "@api.myelect.io/database-middleware";
import {
	ClubMembershipSchema,
	UserSchema,
} from "@api.myelect.io/database-middleware/schemas";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { ClubIdSchema } from "../schemas";

const RequestParamSchema = z.object({
	clubId: ClubIdSchema,
});

const Response200JSONSchema = z.object({
	success: z.literal(true),
	data: z.array(
		ClubMembershipSchema.omit({ clubId: true, userId: true }).safeExtend({
			user: UserSchema.pick({
				id: true,
				firstName: true,
				lastName: true,
				email: true,
			}),
		}),
	),
	error: z.never(),
});

const route = createRoute({
	operationId: "getClubMemberships",
	summary: "Get club memberships",
	description:
		"Returns all members of a club with their user details and role.",
	tags: ["clubs"],
	method: "get",
	path: "/",
	request: {
		params: RequestParamSchema,
	},
	responses: {
		200: {
			description: "Club memberships listed.",
			content: {
				"application/json": {
					schema: Response200JSONSchema,
				},
			},
		},
	},
});

const getClubMemberships = new OpenAPIHono<DatabaseEnv>().openapi(
	route,
	async (c) => {
		const { clubId } = c.req.valid("param");
		const prisma = c.get("prisma");

		const memberships = await prisma.clubMembership.findMany({
			where: { clubId },
			include: {
				user: {
					select: {
						id: true,
						firstName: true,
						lastName: true,
						email: true,
					},
				},
			},
			omit: { clubId: true, userId: true },
			orderBy: { role: "asc" },
		});

		return c.json(
			{
				success: true,
				data: memberships.map((membership) => ({
					...membership,
					user: {
						...membership.user,
						id: UserSchema.shape.id.parse(membership.user.id),
					},
				})),
			},
			200,
		);
	},
);

export default getClubMemberships;
