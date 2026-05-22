import { createPrisma } from "@api.myelect.io/database-middleware";
import { Resend } from "@api.myelect.io/notification-middleware";
import { type HonoToOpenAPIHono, OpenAPIHono } from "@hono/zod-openapi";
import clubs from "@myelect.io/api-clubs";
import elections from "@myelect.io/api-elections";
import escalationRequests from "@myelect.io/api-escalation-requests";
import notifications from "@myelect.io/api-notifications";
import settings from "@myelect.io/api-settings";
import users from "@myelect.io/api-users";
import { renderApiReference } from "@scalar/client-side-rendering";
import { cors } from "hono/cors";
import { scheduledHandler } from "./lib/scheduler/scheduler";
import { etagOf } from "./utils";

export const app = new OpenAPIHono()
	.use(
		cors({
			origin: ["https://myelect.io", "https://www.myelectio.workers.dev"],
		}),
	)
	.route("/clubs", clubs)
	.route("/elections", elections)
	.route("/notifications", notifications)
	.route("/", escalationRequests)
	.route("/", settings)
	.route("/", users)
	.onError((error, c) => {
		console.error(error, error.stack);
		return c.json({ success: false, error: { message: error.message } }, 500);
	});

app
	.get("/", (c) => c.redirect("/docs"))
	.get("/favicon.ico", (c) => c.notFound())
	.get(
		"/docs",
		await (async () => {
			const html = renderApiReference({
				config: { url: "/openapi.json" },
			});
			const blob = new Blob([html], { type: "text/html; charset=UTF-8" });
			const etag = await etagOf(blob);
			return (c) =>
				(c.req.header("If-None-Match") ?? "").split(/,\w*/).includes(etag)
					? c.body(null, 304, {
							"Content-Type": blob.type,
							ETag: etag,
						})
					: c.body(blob.stream(), undefined, {
							"Content-Type": blob.type,
							ETag: etag,
						});
		})(),
	)
	.get(
		"/openapi.json",
		await (async () => {
			const openapiApp = app as HonoToOpenAPIHono<typeof app>;

			const bearerAuth = openapiApp.openAPIRegistry.registerComponent(
				"securitySchemes",
				"bearerAuth",
				{
					type: "http",
					scheme: "bearer",
					bearerFormat: "JWT",
				},
			);

			const json = openapiApp.getOpenAPI31Document({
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
					{ name: "notifications", description: "Notification management" },
					{ name: "settings", description: "User settings" },
				],
			});
			const blob = new Blob([JSON.stringify(json)], {
				type: "application/json",
			});
			const etag = await etagOf(blob);
			return (c) =>
				(c.req.header("If-None-Match") ?? "").split(/,\w*/).includes(etag)
					? c.body(null, 304, {
							"Content-Type": blob.type,
							ETag: etag,
						})
					: c.body(blob.stream(), undefined, {
							"Content-Type": blob.type,
							ETag: etag,
						});
		})(),
	);

export default {
	fetch: app.fetch,
	async scheduled(controller, env) {
		switch (controller.cron) {
			case "* * * * *": {
				const prisma = createPrisma(env.DATABASE);
				const resend = new Resend(env.RESEND_API_KEY);
				await scheduledHandler(prisma, resend);
				break;
			}
		}
	},
} satisfies ExportedHandler<CloudflareBindings>;
