import { Hono } from "hono";

const electionsApp = new Hono();
electionsApp.get("/", (c) => {
	// TODO
	return c.notFound();
});

electionsApp.post("/", (c) => {
	// TODO
	return c.json({}, 400);
});

electionsApp.get("/:electionId", (c) => {
	// biome-ignore lint/correctness/noUnusedVariables: TODO
	const electionId = c.req.param("electionId");

	// TODO
	return c.notFound();
});

electionsApp.put("/:electionId", (c) => {
	// biome-ignore lint/correctness/noUnusedVariables: TODO
	const electionId = c.req.param("electionId");

	// TODO
	return c.json({}, 400);
});

electionsApp.delete("/:electionId", (c) => {
	// biome-ignore lint/correctness/noUnusedVariables: TODO
	const electionId = c.req.param("electionId");

	// TODO
	return c.notFound();
});

export default electionsApp;
