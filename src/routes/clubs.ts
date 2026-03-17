import { Hono } from "hono";
import * as z from "zod";
import { MembershipRole } from "@api.myelect.io/database";
import type { AuthEnv } from "@/middlewares/auth";
import type { PrismaEnv } from "@/middlewares/prisma";

const clubsApp = new Hono<AuthEnv & PrismaEnv>();

// ---------------------------
// Request Schemas
// ---------------------------
/**
 * Only name and category are updatable
 */
const ClubUpdateSchema = z.object({
  name: z.string().min(1).optional(),
  category: z.string().min(1).optional(),
}).refine(
  (data) => data.name !== undefined || data.category !== undefined,
  { message: "At least one of name or category must be provided" },
);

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

/**
 * GET /clubs
 * Returns all clubs.
 */
clubsApp.get("/", async (c) => {
  const prisma = c.get("prisma");
  const clubs = await prisma.club.findMany();
  return c.json(clubs);
});

/**
 * GET /clubs/:clubId
 * Returns a single club by ID.
 */
clubsApp.get("/:clubId", async (c) => {
  const clubId = parseInt(c.req.param("clubId"), 10);
  const prisma = c.get("prisma");

  const club = await prisma.club.findUnique({
    where: { id: clubId },
  });
  if (!club) return c.notFound();

  return c.json(club);
});

/**
 * PUT /clubs/:clubId
 * Updates name and/or category of a club.
 * Body: { name?: string, category?: string }
 * At least one field must be provided.
 */
clubsApp.put("/:clubId", async (c) => {
  const clubId = parseInt(c.req.param("clubId"), 10);
  const prisma = c.get("prisma");

  const body = await c.req.json();
  const parsed = ClubUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: z.treeifyError(parsed.error) }, 400);
  }

  try {
    const club = await prisma.club.update({
      where: { id: clubId },
      data: {
        ...(parsed.data.name && { name: parsed.data.name }),
        ...(parsed.data.category && { category: parsed.data.category }),
      },
    });
    return c.json(club);
  } catch {
    return c.notFound();
  }
});

/**
 * DELETE /clubs/:clubId
 * Deletes a club and all associated memberships and elections.
 * Performs cascade deletion manually since SQLite doesn't enforce FK cascades.
 */
clubsApp.delete("/:clubId", async (c) => {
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
clubsApp.get("/:clubId/members", async (c) => {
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
clubsApp.post("/:clubId/members", async (c) => {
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
clubsApp.put("/:clubId/members/:studentId", async (c) => {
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
clubsApp.delete("/:clubId/members/:studentId", async (c) => {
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

export default clubsApp;