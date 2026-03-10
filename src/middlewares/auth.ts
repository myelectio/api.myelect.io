import { getCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import { getServerAuth } from "@/lib/firebase/server-app";

const SESSION_COOKIE_KEY = "session";

const auth = createMiddleware(async (c, next) => {
	const session = getCookie(c, SESSION_COOKIE_KEY);
	if (!session) return c.json({}, 401);

	const { currentUser } = await getServerAuth(session);
	if (!currentUser) return c.json({}, 401);

	await next();
	return;
});

export default auth;
