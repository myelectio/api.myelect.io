import { Hono } from "hono";
import type { AuthEnv } from "@/middlewares/auth";

const profileRoute = new Hono<AuthEnv>();
profileRoute.get("/", (c) => {
	const userInfo = c.get("user");
	if (!userInfo) return c.notFound();

	return c.json(userInfo);
});

export default profileRoute;
