const textEncoder = new TextEncoder();

const Uint8Array_toHex = (array: Uint8Array) => {
	for (;;) {
		if (!("toHex" in array)) break;
		if (typeof array.toHex !== "function") break;
		const hex = array.toHex();
		if (typeof hex !== "string") break;
		return hex;
	}
	return Array.from(array)
		.map((b) => b.toString(16).padStart(2, "0"))
		.join("");
};

/**
 * Generates a cryptographically secure random token.
 * Returns the raw token as a hex string.
 */
export const generateToken = () =>
	Uint8Array_toHex(crypto.getRandomValues(new Uint8Array(32)));

/**
 * Hashes a value using SHA-256.
 * Used for both token hashing and voter identity hashing.
 */
export const hashValue = async (value: string) => {
	const data = textEncoder.encode(value);
	const hashBuffer = await crypto.subtle.digest("SHA-256", data);
	return Uint8Array_toHex(new Uint8Array(hashBuffer));
};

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
