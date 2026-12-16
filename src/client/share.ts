/**
 * Hands a result to whoever the player wants to show it to. A phone has a share sheet for that;
 * elsewhere the words go to the clipboard, to paste where they like.
 */
export type Shared = "shared" | "copied" | "cancelled" | "failed";

export async function share(text: string, url: string): Promise<Shared> {
  if (typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches) {
    try {
      await navigator.share({ text, url });
      return "shared";
    } catch (e) {
      // Closing the sheet is an answer; anything else, the clipboard may still do.
      if (e instanceof DOMException && e.name === "AbortError") return "cancelled";
    }
  }
  try {
    await navigator.clipboard.writeText(`${text}\n${url}`);
    return "copied";
  } catch {
    return "failed";
  }
}
