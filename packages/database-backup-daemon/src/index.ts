import {
	WorkflowEntrypoint,
	type WorkflowEvent,
	type WorkflowStep,
} from "cloudflare:workers";
import { put } from "@vercel/blob";

export class BackupWorkflow extends WorkflowEntrypoint<CloudflareBindings> {
	override async run(
		_event: WorkflowEvent<unknown>,
		step: WorkflowStep,
	): Promise<void> {
		const request = new Request(
			`https://api.cloudflare.com/client/v4/accounts/${this.env.ACCOUNT_ID}/d1/database/${this.env.DATABASE_ID}/export`,
			{
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					Authorization: `Bearer ${this.env.CLOUDFLARE_API_TOKEN}`,
				},
			},
		);

		const bookmark = await step.do(
			`Starting backup for ${this.env.DATABASE_ID}`,
			async () => {
				const payload = { output_format: "polling" };

				const res = await fetch(request, {
					body: JSON.stringify(payload),
				});
				const { result } = (await res.json()) as {
					result: { at_bookmark?: string };
				};

				// If we don't get `at_bookmark` we throw to retry the step
				if (!result?.at_bookmark) throw new Error("Missing `at_bookmark`");

				return result.at_bookmark;
			},
		);

		await step.do("Check backup status and store it on R2", async () => {
			const payload = { current_bookmark: bookmark };

			const res = await fetch(request, {
				body: JSON.stringify(payload),
			});
			const { result } = (await res.json()) as {
				result?: {
					filename: string;
					signed_url: string;
				};
			};

			// The endpoint sends `signed_url` when the backup is ready to download.
			// If we don't get `signed_url` we throw to retry the step.
			if (!result?.signed_url) throw new Error("Missing `signed_url`");

			const dumpResponse = await fetch(result.signed_url);
			if (!dumpResponse.ok) throw new Error("Failed to fetch dump file");

			await put(result.filename, dumpResponse.body ?? "", {
				access: "private",
				token: this.env.VERCEL_BLOB_READ_WRITE_TOKEN,
			});
		});
	}
}

export default {
	async scheduled(_controller, env, _ctx) {
		const instance = await env.BACKUP_WORKFLOW.create();
		console.log(`Started workflow: ${instance.id}`);
	},
} satisfies ExportedHandler<CloudflareBindings>;
