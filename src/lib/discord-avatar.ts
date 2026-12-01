export function buildDiscordAvatarUrl(
  discordId?: string | null,
  avatar?: string | null,
  size = 256,
): string | null {
  if (!discordId) return null;
  const trimmed = typeof avatar === "string" ? avatar.trim() : "";
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) return trimmed;
  if (trimmed.length > 0 && trimmed !== "discord") {
    const extension = trimmed.startsWith("a_") ? "gif" : "webp";
    return `https://cdn.discordapp.com/avatars/${discordId}/${trimmed}.${extension}?size=${size}`;
  }
  try {
    const defaultIndex = Number((BigInt(discordId) >> 22n) % 6n);
    return `https://cdn.discordapp.com/embed/avatars/${defaultIndex}.png`;
  } catch {
    return "https://cdn.discordapp.com/embed/avatars/0.png";
  }
}
