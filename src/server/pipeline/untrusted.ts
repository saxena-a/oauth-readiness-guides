import "server-only";

// Untrusted text must not be able to close or forge the delimiter blocks around it.
export function neutralizeDelimiters(text: string, tag: string): string {
  return text.replace(new RegExp(`<(/?)(${tag})`, "gi"), "‹$1$2");
}

export function attributeValue(text: string): string {
  return text.replace(/["<>\n\r]/g, " ").trim();
}
