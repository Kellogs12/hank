import { createPublicKey, createVerify } from "crypto";

// Hank's own plugin only updates from a release, and only when it's signed with Hank's key, as on the
// TV and phones (Updates.kt). The key is tv/plugin-signing.pub (tools/plugin-signature-test.mjs checks).
export const BUILT_IN_PLUGIN = "dxbi.plugin.js";
export const BUILT_IN_UPDATE_URL = "https://github.com/Kellogs12/hank/releases/latest/download/dxbi.plugin.js";
const PLUGIN_KEY = "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEBtX8Qutw9g1pmAu1YtVFXWTpdE2o8zOa0wovXFzpH4+WOpYeI1zVThh03q+FzsF4Xh9s8LWPvbGimNq8lNmhpA==";

export function signed(text: string, sig: string, key: string = PLUGIN_KEY): boolean {
    try {
        const pub = createPublicKey({ key: Buffer.from(key, "base64"), format: "der", type: "spki" });
        return createVerify("SHA256").update(Buffer.from(text, "utf8")).verify(pub, Buffer.from(sig.trim(), "base64"));
    } catch {
        return false;
    }
}
