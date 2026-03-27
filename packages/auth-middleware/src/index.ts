import type { PrismaClient, User } from "@api.myelect.io/database";
import {
	type FirebaseOptions,
	type FirebaseServerApp,
	initializeServerApp,
} from "firebase/app";
import { getAuth } from "firebase/auth";
import { createMiddleware } from "hono/factory";

export type AuthEnv = {
	Bindings: {
		FIREBASE_CONFIG: string;
	};
	Variables: {
		prisma?: PrismaClient;
	} & AuthVariables;
};

type AuthVariables = {
	user?: User;
};

const getFirebaseApp = async (
	env: AuthEnv["Bindings"],
	authIdToken?: string,
) => {
	const firebaseConfig: FirebaseOptions = JSON.parse(env.FIREBASE_CONFIG);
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

const authMiddleware = createMiddleware<AuthEnv>(async (c, next) => {
	const prisma = c.get("prisma");
	if (!prisma)
		throw new Error("authMiddleware must be mounted after databaseMiddleware.");

	const authorization = c.req.header("Authorization");
	if (typeof authorization === "undefined") return await next();

	const bearerToken = authorization.match(
		/^Bearer ([A-Za-z0-9_-]*.[A-Za-z0-9_-]*.[A-Za-z0-9_-]*)$/,
	)?.[1];
	if (!bearerToken)
		return c.text("Unauthorized", 401, {
			"WWW-Authenticate": "Bearer",
		});

	const firebaseApp = await getFirebaseApp(c.env, bearerToken);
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
		return c.text("Unauthorized", 401, {
			"WWW-Authenticate": "Bearer",
		});
	return await next();
});

export const requireSuperAdmin = createMiddleware<RequireAuthEnv>(
  async (c, next) => {
    const user = c.get("user");
    if (!user.isSuperAdmin) {
      return c.json({ error: "Superadmin access required" }, 403);
    }
    return await next();
  },
);
export default authMiddleware;
