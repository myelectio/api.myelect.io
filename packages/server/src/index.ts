import { createPrisma } from "@api.myelect.io/database";
import { OpenAPIHono } from "@hono/zod-openapi";
import { Scalar } from "@scalar/hono-api-reference";
import { cors } from "hono/cors";
import { scheduledHandler } from "./lib/scheduler/scheduler";
import auth from "./middlewares/auth";
import prisma from "./middlewares/prisma";
import clubsRoute from "./routes/clubs";
import electionsRoute from "./routes/elections";
import profileRoute from "./routes/profile";

const app = new OpenAPIHono<{ Bindings: CloudflareBindings }>();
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
app.get("/", (c) => c.redirect("/scalar"));
app.get("/favicon.ico", (c) => c.notFound());
app.doc31("/doc", {
	openapi: "3.1.0",
	info: {
		title: "MyElect.io",
		version: (() => {
			const now = new Date();
			return `${now.getUTCFullYear()}.${now.getUTCMonth() + 1}.${now.getUTCDate()}`;
		})(),
	},
});
app.get("/scalar", Scalar({ url: "/doc" }));

app.use(prisma);
app.use(auth);
app.route("/clubs", clubsRoute);
app.route("/elections", electionsRoute);
app.route("/profile", profileRoute);

export default {
	fetch: app.fetch,
	async scheduled(controller, env) {
		switch (controller.cron) {
			case "* * * * *": {
				const prisma = createPrisma(env.DATABASE);
				await scheduledHandler(prisma);
				break;
			}
		}
	},
} satisfies ExportedHandler<CloudflareBindings>;
