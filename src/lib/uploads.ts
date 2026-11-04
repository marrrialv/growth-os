/** Upload rules. The declared type isn't trusted: PDFs and images must match their magic bytes, and text must decode cleanly. */

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

const TYPES: Record<string, { mime: string; text: boolean; magic?: number[] }> = {
  pdf: { mime: "application/pdf", text: false, magic: [0x25, 0x50, 0x44, 0x46] },
  png: { mime: "image/png", text: false, magic: [0x89, 0x50, 0x4e, 0x47] },
  jpg: { mime: "image/jpeg", text: false, magic: [0xff, 0xd8, 0xff] },
  jpeg: { mime: "image/jpeg", text: false, magic: [0xff, 0xd8, 0xff] },
  txt: { mime: "text/plain", text: true },
  md: { mime: "text/markdown", text: true },
  csv: { mime: "text/csv", text: true },
};

export const ACCEPTED_EXTENSIONS = Object.keys(TYPES).map((e) => `.${e}`).join(",");

export type UploadCheck = { ok: true; mime: string; excerpt: string; safeName: string } | { ok: false; error: string };

export function checkUpload(name: string, bytes: Buffer): UploadCheck {
  if (bytes.length === 0) return { ok: false, error: "That file is empty." };
  if (bytes.length > MAX_UPLOAD_BYTES) return { ok: false, error: "Files can be up to 10 MB." };
  const safeName = name.replace(/[^\w.\- ]+/g, "_").replace(/^\.+/, "").slice(0, 120) || "file";
  const extension = safeName.split(".").pop()?.toLowerCase() ?? "";
  const type = TYPES[extension];
  if (!type) return { ok: false, error: "Upload a PDF, image (PNG or JPEG), or text file (TXT, MD or CSV)." };
  if (type.magic && !type.magic.every((byte, i) => bytes[i] === byte)) {
    return { ok: false, error: "That file's contents don't match its type." };
  }
  let excerpt = "";
  if (type.text) {
    const decoded = bytes.toString("utf8");
    // A NUL byte or replacement characters mean this isn't really text.
    if (decoded.includes("\u0000") || decoded.includes("�")) return { ok: false, error: "That file isn't valid text." };
    excerpt = decoded.slice(0, 8000);
  }
  return { ok: true, mime: type.mime, excerpt, safeName };
}
