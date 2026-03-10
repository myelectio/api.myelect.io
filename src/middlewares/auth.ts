import { getCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import type { User } from "@/generated/prisma/client";
import { getServerAuth } from "@/lib/firebase/server-app";
import type { PrismaEnv } from "./prisma";

const SESSION_COOKIE_KEY = "session";

export type AuthEnv = {
	Variables: {
		user: User;
	};
};

const auth = createMiddleware<AuthEnv & PrismaEnv>(async (c, next) => {
	const session = getCookie(c, SESSION_COOKIE_KEY);
	if (!session) return c.json({}, 401);

	const { currentUser } = await getServerAuth(session);
	if (!currentUser?.email) return c.json({}, 401);

	const prisma = c.get("prisma");
	const user = await prisma.user.findUnique({
		where: {
			email: currentUser.email,
		},
	});
	if (!user) return c.json({}, 401);
	c.set("user", user);

	return await next();
});

export default auth;
