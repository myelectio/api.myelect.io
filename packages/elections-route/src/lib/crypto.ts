/**
 * Generates a cryptographically secure random token.
 * Returns the raw token as a hex string.
 */
export function generateToken(): string {
	const buffer = new Uint8Array(32);
	crypto.getRandomValues(buffer);
	return Array.from(buffer)
		.map((b) => b.toString(16).padStart(2, "0"))
		.join("");
}

/**
 * Hashes a value using SHA-256.
 * Used for both token hashing and voter identity hashing.
 */
export async function hashValue(value: string): Promise<string> {
	const encoder = new TextEncoder();
	const data = encoder.encode(value);
	const hashBuffer = await crypto.subtle.digest("SHA-256", data);
	return Array.from(new Uint8Array(hashBuffer))
		.map((b) => b.toString(16).padStart(2, "0"))
		.join("");
}

/**
 * Creates a voter hash from election and user IDs.
 * Prevents duplicate token requests without storing voter identity.
 */
export async function hashVoter(
	electionId: number,
	userId: number,
): Promise<string> {
	return hashValue(`${electionId}:${userId}`);
}
