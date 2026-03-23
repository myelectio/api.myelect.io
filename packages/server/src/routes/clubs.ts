import { MembershipRole, Prisma } from "@api.myelect.io/database";
import { ClubSchema as _ClubSchema } from "@api.myelect.io/database/schemas";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import type { AuthEnv } from "@/middlewares/auth";
import type { PrismaEnv } from "@/middlewares/prisma";

const clubsRoute = new OpenAPIHono<AuthEnv & PrismaEnv>();

const ClubSchema = _ClubSchema.openapi("Club");

export const ClubMembershipCreateSchema = z.object({
	studentId: z.number().int().positive(),
	role: z.enum(MembershipRole).default(MembershipRole.MEMBER),
});

export const ClubMembershipUpdateSchema = z.object({
	role: z.enum(MembershipRole),
});

// ---------------------------
// Routes
// ---------------------------

clubsRoute.openapi(
	createRoute({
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
	}),
	async (c) => {
		const prisma = c.get("prisma");
		const clubs = await prisma.club.findMany();
		return c.json(clubs);
	},
);

clubsRoute.openapi(
	createRoute({
		operationId: "getClubById",
		summary: "Get club by ID",
		description: "Returns a single club by ID.",
		tags: ["clubs"],
		method: "get",
		path: "/{clubId}",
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
	}),
	async (c) => {
		const { clubId } = c.req.valid("param");
		const prisma = c.get("prisma");

		const club = await prisma.club.findUnique({
			where: { id: clubId },
		});
		if (!club) return c.notFound();

		return c.json(club);
	},
);

const ClubUpdateInputSchema = ClubSchema.omit({
	id: true,
})
	.safeExtend({
		name: z.string().min(1, "Club name cannot be empty."),
		category: z.string().min(1, "Club category cannot be empty."),
	})
	.partial()
	.openapi("ClubUpdateInput");

clubsRoute.openapi(
	createRoute({
		summary: "Update club by ID",
		description: "Updates name and/or category of a club.",
		tags: ["clubs"],
		method: "patch",
		path: "/{clubId}",
		request: {
			params: z.object({
				clubId: ClubSchema.shape.id,
			}),
			body: {
				description: "Fields to update",
				content: {
					"application/json": {
						schema: ClubUpdateInputSchema,
					},
				},
			},
		},
		responses: {
			200: {
				description: "Club updated.",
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
	}),
	async (c) => {
		const { clubId } = c.req.valid("param");
		const prisma = c.get("prisma");

		const body = c.req.valid("json");

		try {
			const club = await prisma.club.update({
				where: { id: clubId },
				data: {
					...(body.name && { name: body.name }),
					...(body.category && { category: body.category }),
				},
			});
			return c.json(club);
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

/**
 * DELETE /clubs/:clubId
 * Deletes a club and all associated memberships and elections.
 * Performs cascade deletion manually since SQLite doesn't enforce FK cascades.
 */
clubsRoute.delete("/:clubId", async (c) => {
	const clubId = parseInt(c.req.param("clubId"), 10);
	const prisma = c.get("prisma");

	const club = await prisma.club.findUnique({ where: { id: clubId } });
	if (!club) return c.notFound();

	try {
		await prisma.$transaction([
			prisma.clubMembership.deleteMany({ where: { clubId } }),
			prisma.election.deleteMany({ where: { clubId } }),
			prisma.club.delete({ where: { id: clubId } }),
		]);
		return c.json({ message: "Club deleted" });
	} catch {
		return c.json({ error: "Failed to delete club" }, 400);
	}
});

// ---------------------------
// Memberships
// ---------------------------

/**
 * GET /clubs/:clubId/members
 * Returns all members of a club with their user details and role.
 */
clubsRoute.get("/:clubId/members", async (c) => {
	const clubId = parseInt(c.req.param("clubId")!, 10);
	const prisma = c.get("prisma");

	const club = await prisma.club.findUnique({
		where: { id: clubId },
		include: {
			memberships: {
				include: { student: true },
				orderBy: { role: "asc" },
			},
		},
	});
	if (!club) return c.notFound();

	return c.json(club.memberships);
});

/**
 * POST /clubs/:clubId/members
 * Adds a student as a club member.
 * Body: { studentId: number, role?: MembershipRole }
 * Defaults to MEMBER role if not provided.
 * Student must exist and not already be a member.
 */
clubsRoute.post("/:clubId/members", async (c) => {
	const clubId = parseInt(c.req.param("clubId")!, 10);
	const prisma = c.get("prisma");

	const body = await c.req.json();
	const parsed = ClubMembershipCreateSchema.safeParse(body);
	if (!parsed.success) {
		return c.json({ error: z.treeifyError(parsed.error) }, 400);
	}

	const club = await prisma.club.findUnique({ where: { id: clubId } });
	if (!club) return c.notFound();

	const student = await prisma.user.findUnique({
		where: { id: parsed.data.studentId },
	});
	if (!student) {
		return c.json({ error: "Student not found" }, 404);
	}

	const existing = await prisma.clubMembership.findUnique({
		where: {
			clubId_studentId: { clubId, studentId: parsed.data.studentId },
		},
	});
	if (existing) {
		return c.json({ error: "Student is already a member of this club" }, 409);
	}

	try {
		const membership = await prisma.clubMembership.create({
			data: {
				clubId,
				studentId: parsed.data.studentId,
				role: parsed.data.role,
			},
			include: { student: true },
		});
		return c.json(membership, 201);
	} catch {
		return c.json({ error: "Failed to add member" }, 400);
	}
});

/**
 * PUT /clubs/:clubId/members/:studentId
 * Updates a member's role.
 * Body: { role: MembershipRole }
 */
clubsRoute.put("/:clubId/members/:studentId", async (c) => {
	const clubId = parseInt(c.req.param("clubId")!, 10);
	const studentId = parseInt(c.req.param("studentId")!, 10);
	const prisma = c.get("prisma");

	const body = await c.req.json();
	const parsed = ClubMembershipUpdateSchema.safeParse(body);
	if (!parsed.success) {
		return c.json({ error: z.treeifyError(parsed.error) }, 400);
	}

	const membership = await prisma.clubMembership.findUnique({
		where: { clubId_studentId: { clubId, studentId } },
	});
	if (!membership) return c.notFound();

	try {
		const updated = await prisma.clubMembership.update({
			where: { clubId_studentId: { clubId, studentId } },
			data: { role: parsed.data.role },
			include: { student: true },
		});
		return c.json(updated);
	} catch {
		return c.json({ error: "Failed to update member role" }, 400);
	}
});

/**
 * DELETE /clubs/:clubId/members/:studentId
 * Removes a member from a club.
 * Blocked if member has submitted ballots in any club election.
 */
clubsRoute.delete("/:clubId/members/:studentId", async (c) => {
	const clubId = parseInt(c.req.param("clubId")!, 10);
	const studentId = parseInt(c.req.param("studentId")!, 10);
	const prisma = c.get("prisma");

	const membership = await prisma.clubMembership.findUnique({
		where: { clubId_studentId: { clubId, studentId } },
	});
	if (!membership) return c.notFound();

	const submittedBallot = await prisma.ballot.findFirst({
		where: {
			voterId: studentId,
			submittedAt: { not: null },
			election: { clubId },
		},
	});
	if (submittedBallot) {
		return c.json(
			{ error: "Cannot remove a member who has submitted ballots" },
			400,
		);
	}

	try {
		await prisma.clubMembership.delete({
			where: { clubId_studentId: { clubId, studentId } },
		});
		return c.json({ message: "Member removed" });
	} catch {
		return c.json({ error: "Failed to remove member" }, 400);
	}
});

export default clubsRoute;
