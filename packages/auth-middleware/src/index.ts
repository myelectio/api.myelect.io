import type { DatabaseEnv } from "@api.myelect.io/database-middleware";
import { UserSchema } from "@api.myelect.io/database-middleware/schemas";
import {
	type FirebaseOptions,
	type FirebaseServerApp,
	initializeServerApp,
} from "firebase/app";
import { getAuth } from "firebase/auth";
import { createMiddleware } from "hono/factory";

export type AuthEnv = {
	Bindings: {
		FIREBASE_CONFIG?: string;
	};
	Variables: Partial<DatabaseEnv["Variables"]> & AuthVariables;
};

type AuthVariables = {
	user?: ReturnType<typeof UserSchema.parse>;
};

const getFirebaseApp = async (
	firebaseConfig: FirebaseOptions,
	authIdToken?: string,
) =>
	authIdToken !== undefined
		? initializeServerApp(firebaseConfig, { authIdToken })
		: initializeServerApp(firebaseConfig);

const getFirebaseAuth = async (firebaseApp: FirebaseServerApp) => {
	const firebaseAuth = getAuth(firebaseApp);
	await firebaseAuth.authStateReady();
	return firebaseAuth;
};

export const authMiddleware = (() => {
	let firebaseConfig: FirebaseOptions;

	return createMiddleware<AuthEnv>(async (c, next) => {
		const authorization = c.req.header("Authorization");
		if (typeof authorization === "undefined") return await next();

		const bearerToken = authorization.match(
			/^Bearer ([A-Za-z0-9_-]*.[A-Za-z0-9_-]*.[A-Za-z0-9_-]*)$/,
		)?.[1];
		if (!bearerToken) return await next();

		if (!firebaseConfig) {
			if (!c.env.FIREBASE_CONFIG)
				throw new Error("Missing FIREBASE_CONFIG binding.");
			firebaseConfig = JSON.parse(c.env.FIREBASE_CONFIG);
		}
		const firebaseApp = await getFirebaseApp(firebaseConfig, bearerToken);
		const { currentUser } = await getFirebaseAuth(firebaseApp);
		if (!currentUser?.email) return await next();

		const prisma = c.get("prisma");
		if (!prisma)
			throw new Error(
				"authMiddleware must be mounted after databaseMiddleware.",
			);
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

		c.set("user", { ...user, id: UserSchema.shape.id.parse(user.id) });
		await next();
	});
})();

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
