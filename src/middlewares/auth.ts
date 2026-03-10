import {
	type FirebaseOptions,
	type FirebaseServerApp,
	initializeServerApp,
} from "firebase/app";
import { getAuth } from "firebase/auth";
import { getCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import type { User } from "@/generated/prisma/client";
import type { PrismaEnv } from "./prisma";

const SESSION_COOKIE_KEY = "session";

const getFirebaseApp = async (
	env: CloudflareBindings,
	authIdToken?: string,
) => {
	const FIREBASE_CONFIG = await env.FIREBASE_CONFIG.get();
	console.log("FIREBASE_CONFIG", FIREBASE_CONFIG);
	const firebaseConfig: FirebaseOptions = JSON.parse(FIREBASE_CONFIG);
	const firebaseApp = initializeServerApp(
		firebaseConfig,
		authIdToken != null ? { authIdToken } : undefined,
	);
	return firebaseApp;
};

const getFirebaseAuth = async (firebaseApp: FirebaseServerApp) => {
	const firebaseAuth = getAuth(firebaseApp);
	await firebaseAuth.authStateReady();
	return firebaseAuth;
};

export type AuthEnv = {
	Variables: {
		user: User;
	};
};

const auth = createMiddleware<
	AuthEnv & PrismaEnv & { Bindings: CloudflareBindings }
>(async (c, next) => {
	const session = getCookie(c, SESSION_COOKIE_KEY);
	if (!session) return c.json({}, 401);

	const firebaseApp = await getFirebaseApp(c.env, session);
	const { currentUser } = await getFirebaseAuth(firebaseApp);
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
