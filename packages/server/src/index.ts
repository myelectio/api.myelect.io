import { OpenAPIHono } from "@hono/zod-openapi";
import { Scalar } from "@scalar/hono-api-reference";
import { cors } from "hono/cors";
import auth from "./middlewares/auth";
import prisma from "./middlewares/prisma";
import clubsApp from "./routes/clubs";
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
app.doc("/doc", {
	openapi: "3.0.0",
	info: {
		title: "MyElect.io",
		version: /* @__PURE__ */ new Date().toISOString(),
	},
});
app.get("/scalar", Scalar({ url: "/doc" }));

app.use(prisma);
app.use(auth);
app.route("/clubs", clubsApp);
app.route("/elections", electionsRoute);
app.route("/profile", profileRoute);

export default {
	fetch: app.fetch,
	async scheduled(
		controller: ScheduledController,
		env: CloudflareBindings,
		ctx: ExecutionContext,
	) {},
};
