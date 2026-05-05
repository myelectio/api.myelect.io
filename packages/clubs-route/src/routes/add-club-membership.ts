import {
	ClubMembershipSchema,
	ClubSchema,
	type DatabaseEnv,
	Prisma,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

const ClubMembershipCreateSchema = ClubMembershipSchema.omit({
	clubId: true,
});

const route = createRoute({
	operationId: "addClubMembership",
	summary: "Add club membership",
	description: "Adds a student as a club member.",
	tags: ["clubs"],
	method: "post",
	path: "/",
	request: {
		params: z.object({
			clubId: ClubSchema.shape.id,
		}),
		body: {
			description: "Membership creation parameters",
			content: {
				"application/json": {
					schema: ClubMembershipCreateSchema,
				},
			},
		},
	},
	responses: {
		201: {
			description: "Club membership added.",
			content: {
				"application/json": {
					schema: ClubMembershipSchema,
				},
			},
		},
		404: {
			description: "Club or student not found.",
		},
		409: {
			description: "Student is already a member of this club.",
		},
	},
});

const addClubMembership = new OpenAPIHono<DatabaseEnv>().openapi(
	route,
	async (c) => {
		const { clubId } = c.req.valid("param");
		const prisma = c.get("prisma");

		const body = await c.req.valid("json");

		try {
			const membership = await prisma.clubMembership.create({
				data: {
					club: {
						connect: {
							id: clubId,
						},
					},
					student: {
						connect: {
							id: body.studentId,
						},
					},
					role: body.role,
				},
				include: { student: true },
			});
			return c.json(membership, 201);
		} catch (e) {
			if (e instanceof Prisma.PrismaClientKnownRequestError)
				switch (e.code) {
					case "P2002":
						return c.json(
							{ message: "Student is already a member of this club" },
							409,
						);
					case "P2025":
						return c.notFound();
					default:
						throw e;
				}

			throw e;
		}
	},
);

export default addClubMembership;
