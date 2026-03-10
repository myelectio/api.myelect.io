import { Hono } from "hono";
import type { AuthEnv } from "@/middlewares/auth";
import type { PrismaEnv } from "@/middlewares/prisma";

const electionsApp = new Hono<AuthEnv & PrismaEnv>();
electionsApp.get("/", async (c) => {
	const prisma = c.get("prisma");
	const elections = await prisma.election.findMany();
	return c.json(elections);
});

electionsApp.post("/", (c) => {
	// TODO
	return c.json({}, 400);
});

electionsApp.get("/:electionId", async (c) => {
	const electionId = parseInt(c.req.param("electionId"), 10);

	const prisma = c.get("prisma");
	const election = await prisma.election.findUnique({
		where: {
			id: electionId,
		},
	});
	if (!election) return c.notFound();

	return c.json(election);
});

electionsApp.put("/:electionId", (c) => {
	// biome-ignore lint/correctness/noUnusedVariables: TODO
	const electionId = parseInt(c.req.param("electionId"), 10);

	// TODO
	return c.json({}, 400);
});

electionsApp.delete("/:electionId", async (c) => {
	const electionId = parseInt(c.req.param("electionId"), 10);

	const prisma = c.get("prisma");
	await prisma.election.delete({
		where: {
			id: electionId,
		},
	});

	return c.json({});
});

electionsApp.get("/:electionId/candidates", (c) => {
	// biome-ignore lint/correctness/noUnusedVariables: TODO
	const electionId = c.req.param("electionId");

	// TODO
	return c.notFound();
});

electionsApp.post("/:electionId/ballots", (c) => {
	const electionId = c.req.param("electionId");
	// TODO
	return c.json({}, 400);
});

export default electionsApp;
