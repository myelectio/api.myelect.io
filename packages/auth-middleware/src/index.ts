import type { DatabaseEnv, User } from "@api.myelect.io/database-middleware";
import {
	type FirebaseOptions,
	type FirebaseServerApp,
	initializeServerApp,
} from "firebase/app";
import { getAuth } from "firebase/auth";
import { createMiddleware } from "hono/factory";

export type AuthEnv = {
	Bindings: Partial<AuthBindings>;
	Variables: Partial<DatabaseEnv["Variables"]> & AuthVariables;
};

type AuthBindings = {
	FIREBASE_CONFIG: string;
};

type AuthVariables = {
	user?: User;
};

const getFirebaseApp = async (
	firebaseConfig: FirebaseOptions,
	authIdToken?: string,
) => {
	return initializeServerApp(
		firebaseConfig,
		authIdToken != null ? { authIdToken } : undefined,
	);
};

const getFirebaseAuth = async (firebaseApp: FirebaseServerApp) => {
	const firebaseAuth = getAuth(firebaseApp);
	await firebaseAuth.authStateReady();
	return firebaseAuth;
};

export const authMiddleware = createMiddleware<AuthEnv>(async (c, next) => {
	if (!c.env.FIREBASE_CONFIG)
		throw new Error("Missing FIREBASE_CONFIG binding.");

	const prisma = c.get("prisma");
	if (!prisma)
		throw new Error("authMiddleware must be mounted after databaseMiddleware.");

	const authorization = c.req.header("Authorization");
	if (typeof authorization === "undefined") return await next();

	const bearerToken = authorization.match(
		/^Bearer ([A-Za-z0-9_-]*.[A-Za-z0-9_-]*.[A-Za-z0-9_-]*)$/,
	)?.[1];
	if (!bearerToken) return await next();

	const firebaseConfig = JSON.parse(c.env.FIREBASE_CONFIG);
	const firebaseApp = await getFirebaseApp(firebaseConfig, bearerToken);
	const { currentUser } = await getFirebaseAuth(firebaseApp);
	if (!currentUser?.email) return await next();

	const user = await prisma.user.upsert({
		where: {
			email: currentUser.email,
		},
		update: {},
		create: {
			email: currentUser.email,
			...splitNames(currentUser.displayName ?? ""),
		},
	});
	if (!user) return await next();

	c.set("user", user);
	await next();
});

const splitNames = (name: string) => {
	const match = name.match(/^\s*(.*?)(?:\s+(\S+))?\s*$/) ?? [];
	return {
		firstName: match[1] ?? "",
		lastName: match[2] ?? "",
	};
};

export type RequireAuthEnv = {
	Variables: Required<AuthVariables>;
};
export const requireAuth = createMiddleware<RequireAuthEnv>(async (c, next) => {
	const user = c.get("user");
	if (!user)
		return c.json({ message: "Sign-in requred." }, 401, {
			"WWW-Authenticate": "Bearer",
		});
	return await next();
});

export const requireSuperAdmin = createMiddleware<RequireAuthEnv>(
	async (c, next) => {
		const user = c.get("user");
		if (!user.isSuperAdmin)
			return c.json(
				{ message: "Access only available to super administrator." },
				403,
			);
		return await next();
	},
);
