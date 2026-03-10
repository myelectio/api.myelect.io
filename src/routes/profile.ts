import { Hono } from "hono";
import type { AuthEnv } from "@/middlewares/auth";

const profileApp = new Hono<AuthEnv>();
profileApp.get("/", (c) => {
	const userInfo = c.get("user");
	if (!userInfo) return c.notFound();

	return c.json(userInfo);
});

export default profileApp;
