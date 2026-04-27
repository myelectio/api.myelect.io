// import { createPrisma } from "@api.myelect.io/database-middleware";
import { OpenAPIHono } from "@hono/zod-openapi";
import clubs from "@myelect.io/api-clubs";
import elections from "@myelect.io/api-elections";
import settings from "@myelect.io/api-settings";
import { Scalar } from "@scalar/hono-api-reference";
import { cors } from "hono/cors";
import { disableSSG } from "hono/ssg";
// import { scheduledHandler } from "./lib/scheduler/scheduler";
import clubsRoute from "./routes/clubs";
import electionsRoute from "./routes/elections";
import escalationsRoute from "./routes/escalations";
import notificationsApp from "./routes/notifications";

const app = new OpenAPIHono<{ Bindings: CloudflareBindings }>();
app.use(
	cors({
		origin: ["https://myelect.io", "https://www.myelectio.workers.dev"],
	}),
);

// Exclude from worker code, only generate static assets.
if (!import.meta.env.PROD || import.meta.env.SSR) {
	app.get("/", (c) => c.redirect("/docs"));
	app.get("/favicon.ico", (c) => c.notFound());
	app.get(
		"/docs",
		Scalar({
			url: "/openapi.json",
		}),
	);

	const bearerAuth = app.openAPIRegistry.registerComponent(
		"securitySchemes",
		"bearerAuth",
		{
			type: "http",
			scheme: "bearer",
			bearerFormat: "JWT",
		},
	);

	app.doc31("/openapi.json", {
		openapi: "3.1.0",
		info: {
			title: "MyElect.io",
			version: "0.0.0",
		},
		security: [
			{
				[bearerAuth.name]: [],
			},
		],
		tags: [
			{ name: "clubs", description: "Club management" },
			{ name: "elections", description: "Election management" },
			{ name: "settings", description: "User settings" },
		],
	});
}

app.use(disableSSG());
app.route("/clubs", clubs);
app.route("/clubs", clubsRoute);
app.route("/elections", elections);
app.route("/elections", electionsRoute);
app.route("/escalations", escalationsRoute);
app.route("/notifications", notificationsApp);
app.route("/settings", settings);

export default {
	fetch: app.fetch,
	async scheduled(controller, _env) {
		switch (controller.cron) {
			case "* * * * *": {
				// const prisma = createPrisma(env.DATABASE);
				// await scheduledHandler(prisma);
				break;
			}
		}
	},
} satisfies ExportedHandler<CloudflareBindings>;
