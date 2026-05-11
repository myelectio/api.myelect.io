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
import { etag } from "hono/etag";
import { scheduledHandler } from "./lib/scheduler/scheduler";

// import { scheduledHandler } from "./lib/scheduler/scheduler";

export const app = new OpenAPIHono()
	.use(
		cors({
			origin: ["https://myelect.io", "https://www.myelectio.workers.dev"],
		}),
	)
	.route("/clubs", clubs)
	.route("/elections", elections)
	.route("/notifications", notifications)
	.route("/settings", settings)
	.route("/", escalationRequests)
	.route("/", users);

app
	.get("/", (c) => c.redirect("/docs"))
	.get("/favicon.ico", (c) => c.notFound())
	.get(
		"/docs",
		await (async () => {
			const html = renderApiReference({
				config: { url: "/openapi.json" },
			});
			const bytes = new TextEncoder().encode(html);
			const digest = await crypto.subtle.digest(
				"SHA-1",
				bytes.buffer as ArrayBuffer,
			);
			const digestHex = Array.from(new Uint8Array(digest))
				.map((b) => b.toString(16).padStart(2, "0"))
				.join("");
			const etag = `"${digestHex}"`;
			return (c) => {
				if ((c.req.header("If-None-Match") ?? "").split(/,\w*/).includes(etag))
					return c.body(null, 304, {
						"Content-Type": "text/html; charset=UTF-8",
						ETag: etag,
					});
				return c.html(html, undefined, {
					ETag: etag,
				});
			};
		})(),
	)
	.get(
		"/openapi.json",
		etag(),
		(() => {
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
			const text = JSON.stringify(json);
			const blob = new Blob([text], { type: "application/json" });
			return (c) =>
				c.body(blob.stream(), undefined, {
					"Content-Type": blob.type,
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
