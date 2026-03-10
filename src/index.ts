import { Hono } from "hono";
import { cors } from "hono/cors";
import auth from "./middlewares/auth";
import prisma from "./middlewares/prisma";
import clubsApp from "./routes/clubs";
import electionsApp from "./routes/elections";
import profileApp from "./routes/profile";

const app = new Hono<{ Bindings: CloudflareBindings }>();
app.use(
	cors({
		origin: [
			"https://myelect.io",
			"https://www.myelectio.workers.dev",
			// biome-ignore lint/complexity/useLiteralKeys: ts(4111)
			...(process.env["NODE_ENV"] === "development"
				? ["http://localhost:3000"]
				: []),
		],
	}),
);
app.use(prisma);
app.use(auth);
app.route("/clubs", clubsApp);
app.route("/elections", electionsApp);
app.route("/profile", profileApp);

export default app;
