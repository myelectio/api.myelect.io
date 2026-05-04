import {
	ClubMembershipSchema,
	type DatabaseEnv,
	Prisma,
} from "@api.myelect.io/database-middleware";
import { createRoute, OpenAPIHono } from "@hono/zod-openapi";

const route = createRoute({
	operationId: "deleteClubMembership",
	summary: "Delete club membership",
	description: "Deletes a member's role.",
	tags: ["clubs"],
	method: "delete",
	path: "/",
	middleware: [] as const,
	request: {
		params: ClubMembershipSchema.pick({ clubId: true, studentId: true }),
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

const deleteClubMembership = new OpenAPIHono<DatabaseEnv>();
deleteClubMembership.openapi(route, async (c) => {
	const { clubId, studentId } = c.req.valid("param");
	const prisma = c.get("prisma");

	const membershipCount = await prisma.clubMembership.count({
		where: { clubId, studentId },
		take: 1,
	});
	if (membershipCount === 0) return c.notFound();

	const submittedBallotCount = await prisma.ballot.count({
		where: {
			voterId: studentId,
			submittedAt: { not: null },
			election: { clubId },
		},
		take: 1,
	});
	if (submittedBallotCount > 0)
		return c.json(
			{ error: "Cannot remove a member who has submitted ballots" },
			400,
		);

	try {
		const membership = await prisma.clubMembership.delete({
			where: { clubId_studentId: { clubId, studentId } },
		});
		return c.json(membership);
	} catch (e) {
		if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025")
			return c.notFound();
		throw e;
	}
});

export default deleteClubMembership;
