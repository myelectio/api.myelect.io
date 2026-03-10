import { Hono } from "hono";
import type { AuthEnv } from "@/middlewares/auth";
import type { PrismaEnv } from "@/middlewares/prisma";

const clubsApp = new Hono<AuthEnv & PrismaEnv>();
clubsApp.get("/", async (c) => {
	const prisma = c.get("prisma");
	const clubs = await prisma.club.findMany();
	return c.json(clubs);
});

clubsApp.post("/", (c) => {
	// TODO
	return c.json({}, 400);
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

clubsApp.put("/:clubId", (c) => {
	// biome-ignore lint/correctness/noUnusedVariables: TODO
	const clubId = c.req.param("clubId");

	// TODO
	return c.json({}, 400);
});

clubsApp.delete("/:clubId", async (c) => {
	return c.json({}, 403);

	// const clubId = parseInt(c.req.param("clubId"), 10);

	// const prisma = c.get("prisma");
	// await prisma.club.delete({
	// 	where: {
	// 		id: clubId,
	// 	},
	// });

	// return c.json({});
});

export default clubsApp;
