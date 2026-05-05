import {
	WorkflowEntrypoint,
	type WorkflowEvent,
	type WorkflowStep,
} from "cloudflare:workers";
import { put } from "@vercel/blob";
import Cloudflare from "cloudflare";

export class BackupWorkflow extends WorkflowEntrypoint<CloudflareBindings> {
	override async run(
		_event: WorkflowEvent<unknown>,
		step: WorkflowStep,
	): Promise<void> {
		const cloudflare = new Cloudflare({
			apiToken: this.env.CLOUDFLARE_API_TOKEN,
		});

		const bookmark = await step.do("Starting backup", async () => {
			const response = await cloudflare.d1.database.export(
				this.env.DATABASE_ID,
				{
					account_id: this.env.ACCOUNT_ID,
					output_format: "polling",
				},
			);

			// If we don't get `at_bookmark` we throw to retry the step
			if (!response.at_bookmark) throw new Error("Missing `at_bookmark`");

			return response.at_bookmark;
		});

		const { url, filename } = await step.do(
			"Waiting for backup to be ready",
			{
				retries: {
					limit: 60,
					delay: 10_000,
					backoff: "constant",
				},
			},
			async () => {
				const response = await cloudflare.d1.database.export(
					this.env.DATABASE_ID,
					{
						account_id: this.env.ACCOUNT_ID,
						output_format: "polling",
						current_bookmark: bookmark,
					},
				);

				// The endpoint sends `signed_url` when the backup is ready to download.
				// If we don't get `signed_url` we throw to retry the step.
				if (!response.result?.signed_url || !response.result?.filename)
					throw new Error(response.error, { cause: response });
				return {
					url: response.result.signed_url,
					filename: response.result.filename,
				};
			},
		);

		await step.do("Transferring backup to Vercel Blob Storage", async () => {
			const response = await fetch(url);
			if (!response.ok) throw new Error("Failed to download backup");

			await put(filename, response.body ?? "", {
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
