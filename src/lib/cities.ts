export const ONLINE_PLACE = "Online / Zdalnie";
export const ONLINE_CITY = ONLINE_PLACE;

const PLACE_PATTERN = /^[\p{L}\p{M}0-9 .,'’\-()/&]+$/u;

export function placeKey(value: string): string {
  return value.replace(/\s+/g, " ").trim().toLocaleLowerCase("pl-PL");
}

export function isOnlinePlace(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const place = value.replace(/\s+/g, " ").trim();
  return /^(online(\s*\/\s*(zdalnie|remote))?|zdalnie|remote|онлайн(\s*\/\s*(удалённо|удаленно|віддалено))?|удалённо|удаленно|віддалено)$/i.test(place);
}

export function normalizePlace(value: unknown): string {
  if (typeof value !== "string") return "";
  const place = value.replace(/\s+/g, " ").trim().slice(0, 80);
  if (!place) return "";
  if (isOnlinePlace(place)) return ONLINE_PLACE;
  if (!PLACE_PATTERN.test(place)) return "";
  return place;
}

export function displayPlace(value: string): string {
  const place = normalizePlace(value);
  if (!place || place === ONLINE_PLACE) return place;
  if (place !== place.toLocaleLowerCase("pl-PL")) return place;
  return place.replace(/(^|[\s\-'’])(\p{L})/gu, (_, sep: string, letter: string) => `${sep}${letter.toLocaleUpperCase("pl-PL")}`);
}

export function onlineLabel(lang: "pl" | "en" | "de" | "ru" | "uk"): string {
  if (lang === "pl") return "Online / Zdalnie";
  if (lang === "ru") return "Онлайн / Удалённо";
  if (lang === "uk") return "Онлайн / Віддалено";
  return "Online / Remote";
}

export function locationLabel(
  region: string | null | undefined,
  city: string | null | undefined,
  lang: "pl" | "en" | "de" | "ru" | "uk",
): string {
  if (isOnlinePlace(region) || isOnlinePlace(city) || city === ONLINE_PLACE || region === ONLINE_PLACE) {
    if (lang === "de") return "Standort nicht angegeben";
    if (lang === "ru") return "Место не указано";
    if (lang === "uk") return "Місце не вказано";
    return lang === "pl" ? "Lokalizacja niepodana" : "Location not set";
  }
  if (city && region) return `📍 ${city}, ${region}`;
  if (city) return `📍 ${city}`;
  if (region) return `📍 ${region}`;
  if (lang === "de") return "Standort nicht angegeben";
  if (lang === "ru") return "Место не указано";
  if (lang === "uk") return "Місце не вказано";
  return lang === "pl" ? "Lokalizacja niepodana" : "Location not set";
}

export function telegramLocation(region: string | null | undefined, city: string | null | undefined): string {
  if (isOnlinePlace(region) || isOnlinePlace(city) || city === ONLINE_PLACE) return "";
  if (city && region) return `📍 ${city}, ${region}`;
  if (city) return `📍 ${city}`;
  return "";
}
