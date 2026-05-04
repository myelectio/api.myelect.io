import {
	ClubMembershipSchema,
	ClubSchema,
	type DatabaseEnv,
	Prisma,
	UserSchema,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

const ClubMembershipUpdateSchema = ClubMembershipSchema.omit({
	clubId: true,
	studentId: true,
});

const route = createRoute({
	operationId: "updateClubMembership",
	summary: "Update club membership",
	description: "Updates a member's role.",
	tags: ["clubs"],
	method: "patch",
	path: "/",
	request: {
		params: z.object({
			clubId: ClubSchema.shape.id,
			studentId: UserSchema.shape.id,
		}),
		body: {
			description: "Membership update parameters",
			content: {
				"application/json": {
					schema: ClubMembershipUpdateSchema,
				},
			},
		},
	},
	responses: {
		200: {
			description: "Club membership updated.",
			content: {
				"application/json": {
					schema: ClubMembershipSchema,
				},
			},
		},
		404: {
			description: "Club membership not found.",
		},
	},
});

const updateClubMembership = new OpenAPIHono<DatabaseEnv>();
updateClubMembership.openapi(route, async (c) => {
	const { clubId, studentId } = c.req.valid("param");
	const prisma = c.get("prisma");

	const body = await c.req.valid("json");

	try {
		const membership = await prisma.clubMembership.update({
			where: {
				clubId_studentId: {
					clubId,
					studentId,
				},
			},
			data: body,
		});
		return c.json(membership);
	} catch (e) {
		if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025")
			return c.notFound();
		throw e;
	}
});

export default updateClubMembership;
