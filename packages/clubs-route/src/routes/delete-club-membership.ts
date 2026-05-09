import { type DatabaseEnv, Prisma } from "@api.myelect.io/database-middleware";
import { ClubMembershipSchema } from "@api.myelect.io/database-middleware/schemas";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { ClubIdSchema, UserIdSchema } from "../schemas";

const route = createRoute({
	operationId: "deleteClubMembership",
	summary: "Delete club membership",
	description: "Deletes a member's role.",
	tags: ["clubs"],
	method: "delete",
	path: "/",
	request: {
		params: z.object({
			clubId: ClubIdSchema,
			userId: UserIdSchema,
		}),
	},
	responses: {
		200: {
			description: "Club membership deleted.",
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

const deleteClubMembership = new OpenAPIHono<DatabaseEnv>().openapi(
	route,
	async (c) => {
		const { clubId, userId } = c.req.valid("param");
		const prisma = c.get("prisma");

		const submittedBallotCount = await prisma.ballot.count({
			where: {
				voterId: userId,
				submittedAt: { not: null },
				election: { clubId },
			},
			take: 1,
		});
		if (submittedBallotCount > 0)
			return c.json(
				{ message: "Cannot remove a member who has submitted ballots" },
				400,
			);

		try {
			const membership = await prisma.clubMembership.delete({
				where: { clubId_userId: { clubId, userId } },
			});
			return c.json(membership);
		} catch (e) {
			if (
				e instanceof Prisma.PrismaClientKnownRequestError &&
				e.code === "P2025"
			)
				return c.notFound();
			throw e;
		}
	},
);

export default deleteClubMembership;
