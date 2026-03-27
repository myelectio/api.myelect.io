import { requireAuth, requireSuperAdmin, type RequireAuthEnv } from "@api.myelect.io/auth-middleware";
import {
	type DatabaseEnv,
	MembershipRole,
} from "@api.myelect.io/database-middleware";
import { OpenAPIHono, z } from "@hono/zod-openapi";

const clubsRoute = new OpenAPIHono<DatabaseEnv & RequireAuthEnv>();

export const ClubMembershipCreateSchema = z.object({
	studentId: z.number().int().positive(),
	role: z.enum(MembershipRole).default(MembershipRole.MEMBER),
});

export const ClubMembershipUpdateSchema = z.object({
	role: z.enum(MembershipRole),
});

// ---------------------------
// Memberships
// ---------------------------

/**
 * GET /clubs/:clubId/members
 * Returns all members of a club with their user details and role.
 */
clubsRoute.get("/:clubId/members", async (c) => {
	const clubId = parseInt(c.req.param("clubId"), 10);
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
	const clubId = parseInt(c.req.param("clubId"), 10);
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
	const clubId = parseInt(c.req.param("clubId"), 10);
	const studentId = parseInt(c.req.param("studentId"), 10);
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
	const clubId = parseInt(c.req.param("clubId"), 10);
	const studentId = parseInt(c.req.param("studentId"), 10);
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

/**
 * POST /clubs/:clubId/members/:studentId/promote
 * Escalates a club member to admin role.
 * Superadmin only.
 * Member must already exist in the club.
 */
clubsRoute.post(
  "/:clubId/members/:studentId/promote",
  requireAuth,
  requireSuperAdmin,
  async (c) => {
    const clubId = parseInt(c.req.param("clubId")!, 10);
    const studentId = parseInt(c.req.param("studentId")!, 10);
    const prisma = c.get("prisma");

    const membership = await prisma.clubMembership.findUnique({
      where: { clubId_studentId: { clubId, studentId } },
      include: { student: true },
    });
    if (!membership) return c.notFound();

    if (membership.role === MembershipRole.ADMIN) {
      return c.json({ error: "Member is already an admin" }, 409);
    }

    try {
      const updated = await prisma.clubMembership.update({
        where: { clubId_studentId: { clubId, studentId } },
        data: { role: MembershipRole.ADMIN },
        include: { student: true },
      });
      return c.json(updated);
    } catch {
      return c.json({ error: "Failed to promote member" }, 400);
    }
  },
);

/**
 * POST /clubs/:clubId/members/:studentId/demote
 * Demotes a club admin back to member role.
 * Superadmin only.
 * Member must already exist in the club.
 */
clubsRoute.post(
  "/:clubId/members/:studentId/demote",
  requireAuth,
  requireSuperAdmin,
  async (c) => {
    const clubId = parseInt(c.req.param("clubId")!, 10);
    const studentId = parseInt(c.req.param("studentId")!, 10);
    const prisma = c.get("prisma");

    const membership = await prisma.clubMembership.findUnique({
      where: { clubId_studentId: { clubId, studentId } },
      include: { student: true },
    });
    if (!membership) return c.notFound();

    if (membership.role === MembershipRole.MEMBER) {
      return c.json({ error: "Member is already a regular member" }, 409);
    }

    try {
      const updated = await prisma.clubMembership.update({
        where: { clubId_studentId: { clubId, studentId } },
        data: { role: MembershipRole.MEMBER },
        include: { student: true },
      });
      return c.json(updated);
    } catch {
      return c.json({ error: "Failed to demote member" }, 400);
    }
  },
);

export default clubsRoute;
