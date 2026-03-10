import { Hono } from "hono";
import type { AuthEnv } from "@/middlewares/auth";

const profileApp = new Hono<AuthEnv>();
profileApp.get("/", (c) => {
	const user = c.get("user");

	return c.json(user);
});

export default profileApp;
