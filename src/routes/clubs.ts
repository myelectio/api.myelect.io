import { Hono } from "hono";
import * as z from "zod";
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

export default clubsApp;