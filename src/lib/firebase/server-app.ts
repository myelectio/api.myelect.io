import { initializeServerApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import firebaseConfig from "./config";

export function getServerApp(authIdToken: string | undefined) {
	return initializeServerApp(
		firebaseConfig,
		authIdToken ? { authIdToken } : undefined,
	);
}

export async function getServerAuth(authIdToken: string | undefined) {
	const firebaseServerApp = getServerApp(authIdToken);

	const auth = getAuth(firebaseServerApp);
	await auth.authStateReady();

	return auth;
}
