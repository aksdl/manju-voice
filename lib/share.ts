// Share the doctor report as a link whose data lives entirely in the URL hash (#…), so the report
// never touches a server: the caregiver's phone builds the link; the doctor's phone reads it.
// The payload is gzip-compressed (CompressionStream) then base64url-encoded to keep the link short.
// Browser-only (CompressionStream / btoa); call these after mount, never during SSR.

import type { Report } from "./report";

export type SharePayload = {
  v: 1;
  patient: string; // display string, e.g. "Mother (अम्मा)"
  caregiverName: string;
  hospitalName: string;
  report: Report;
};

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(s: string): Uint8Array {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function gzip(str: string): Promise<Uint8Array> {
  const input = new TextEncoder().encode(str);
  const cs = new CompressionStream("gzip");
  const buf = await new Response(new Blob([input as BlobPart]).stream().pipeThrough(cs)).arrayBuffer();
  return new Uint8Array(buf);
}

async function gunzip(bytes: Uint8Array): Promise<string> {
  const ds = new DecompressionStream("gzip");
  const buf = await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(ds)).arrayBuffer();
  return new TextDecoder().decode(buf);
}

/** Build the code that goes after the # in the doctor link. */
export async function encodeShare(payload: SharePayload): Promise<string> {
  return toBase64Url(await gzip(JSON.stringify(payload)));
}

/** Read a code from a doctor link back into a payload. Returns null on anything malformed. */
export async function decodeShare(code: string): Promise<SharePayload | null> {
  try {
    const json = await gunzip(fromBase64Url(code));
    const obj = JSON.parse(json) as unknown;
    if (
      obj &&
      typeof obj === "object" &&
      (obj as SharePayload).v === 1 &&
      (obj as SharePayload).report &&
      typeof (obj as SharePayload).report === "object"
    ) {
      return obj as SharePayload;
    }
    return null;
  } catch {
    return null;
  }
}

/** The full doctor link for a payload, e.g. https://host/d#<code>. */
export async function doctorLink(origin: string, payload: SharePayload): Promise<string> {
  return `${origin}/d#${await encodeShare(payload)}`;
}
