const Uint8Array_toHex = (self: Uint8Array) =>
	Array.from(self)
		.map((b) => b.toString(16).padStart(2, "0"))
		.join("");

export const etagOf = async (data: string | Blob | ArrayBuffer) => {
	if (typeof data === "string") data = new Blob([data]);
	if (data instanceof Blob) data = await data.arrayBuffer();
	const digest = await crypto.subtle.digest("SHA-1", data);
	const digestHex = Uint8Array_toHex(new Uint8Array(digest));
	return `"${digestHex}"`;
};
