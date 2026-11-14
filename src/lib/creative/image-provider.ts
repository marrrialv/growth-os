import "server-only";

/**
 * Optional image generation, for backgrounds and illustrations only. Never for screenshots of
 * the user's product: those must be real uploads. Off unless IMAGE_PROVIDER and its key are set.
 *
 * The OpenAI provider below is written against its documented images endpoint but hasn't been run
 * against the live service from this project. Treat it as needing a live test before launch.
 */

export type ImageSize = "portrait" | "square" | "tall";

export function imageProviderName(): string | null {
  if (process.env.IMAGE_PROVIDER === "openai" && process.env.OPENAI_API_KEY) return "openai";
  return null;
}

export class ImageProviderError extends Error {}

const SIZES: Record<ImageSize, string> = { portrait: "1024x1536", tall: "1024x1536", square: "1024x1024" };

/** Every generated image gets the same guard rails, whatever the model was asked. */
export function safeImagePrompt(prompt: string) {
  return `${prompt.slice(0, 900)}\n\nStyle: a clean background or illustration for a social media slide. No text, letters, numbers, logos, watermarks, user interfaces, app screens or devices showing software. Leave calm space for text to be placed on top.`;
}

export async function generateImage(prompt: string, size: ImageSize): Promise<{ bytes: Buffer; mime: "image/png"; provider: string }> {
  const provider = imageProviderName();
  if (provider !== "openai") throw new ImageProviderError("Image generation isn't configured on this server.");
  const response = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: process.env.IMAGE_MODEL || "gpt-image-1", prompt: safeImagePrompt(prompt), size: SIZES[size], n: 1 }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) {
    console.error("Image generation failed:", response.status);
    throw new ImageProviderError(response.status === 400 ? "The image provider declined that image." : "The image provider had a problem. Try again shortly.");
  }
  const json = (await response.json()) as { data?: { b64_json?: string }[] };
  const b64 = json.data?.[0]?.b64_json;
  if (!b64) throw new ImageProviderError("The image provider returned no image.");
  return { bytes: Buffer.from(b64, "base64"), mime: "image/png", provider };
}
