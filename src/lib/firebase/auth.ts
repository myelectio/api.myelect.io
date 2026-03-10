import { GoogleAuthProvider } from "firebase/auth";

export const provider = new GoogleAuthProvider();
provider.setCustomParameters({
	hd: "monash.edu", // Hosted domain
});
