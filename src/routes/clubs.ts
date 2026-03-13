import { Hono } from "hono";
import type { AuthEnv } from "@/middlewares/auth";
import type { PrismaEnv } from "@/middlewares/prisma";

const clubsApp = new Hono<AuthEnv & PrismaEnv>();
clubsApp.get("/", async (c) => {
	const prisma = c.get("prisma");
	const clubs = await prisma.club.findMany();
	return c.json(clubs);
});

clubsApp.get("/:clubId", async (c) => {
	const clubId = parseInt(c.req.param("clubId"), 10);

	const prisma = c.get("prisma");
	const club = await prisma.club.findUnique({
		where: {
			id: clubId,
		},
	});
	if (!club) return c.notFound();

	return c.json(club);
});

clubsApp.put("/:clubId", async (c) => {
	const clubId = parseInt(c.req.param("clubId"), 10);
	const prisma = c.get("prisma");

	const body = await c.req.json();

	if (!body.name && !body.category) {
		return c.json({ error: "No fields to update." }, 400);
	}

	try {
		const club = await prisma.club.update({
			where: { id: clubId },
			data: {
				...(body.name && { name: body.name }),
				...(body.category && { category: body.category }),
			},
		});
		return c.json(club);
	} catch {
		return c.notFound();
	}
});

clubsApp.delete("/:clubId", async (c) => {
	// CASCADE DELETION
	const clubId = parseInt(c.req.param("clubId"), 10);
	const prisma = c.get("prisma");

	await prisma.clubMembership.deleteMany({
		where: { clubId: clubId },
	});

	await prisma.election.deleteMany({
		where: { clubId: clubId },
	});

	await prisma.club.delete({
		where: { id: clubId },
	});
});

export default clubsApp;
