import { Hono } from "hono";

const profileApp = new Hono();
profileApp.get("/", (c) => {
	// TODO
	return c.notFound();
});

export default profileApp;
