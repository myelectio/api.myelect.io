import { env } from "cloudflare:workers";
import type { FirebaseOptions } from "firebase/app";

const FIREBASE_CONFIG = await env.FIREBASE_CONFIG.get();

const firebaseConfig: FirebaseOptions = JSON.parse(FIREBASE_CONFIG);

export default firebaseConfig;
