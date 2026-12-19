export const NAVBAR_CATALOG = [
  {
    id: "accueil",
    label: "Accueil",
    description: "Page d'accueil et tendances",
    to: "/",
    exact: true,
    group: "pages",
  },
  {
    id: "catalogue",
    label: "Catalogue",
    description: "Parcourir et filtrer tous les animés",
    to: "/catalogue",
    exact: false,
    group: "pages",
  },
  {
    id: "ma-liste",
    label: "Ma Liste",
    description: "Vos animés en cours, à voir et favoris",
    to: "/ma-liste",
    exact: false,
    group: "perso",
  },
  {
    id: "profil",
    label: "Profil",
    description: "Statistiques, historique et avatar",
    to: "/profil",
    exact: false,
    group: "perso",
  },
  {
    id: "parametres",
    label: "Paramètres",
    description: "Personnalisation du site",
    to: "/parametres",
    exact: false,
    group: "perso",
  },
] as const;

export type NavbarItemId = (typeof NAVBAR_CATALOG)[number]["id"];
export type NavbarCatalogItem = (typeof NAVBAR_CATALOG)[number];

export const DEFAULT_NAVBAR_ITEMS: readonly NavbarItemId[] = ["accueil", "catalogue", "ma-liste"];

export const MAX_NAVBAR_ITEMS = 5;

const NAVBAR_MAP = new Map<string, NavbarCatalogItem>(
  NAVBAR_CATALOG.map((item) => [item.id, item]),
);

export function isNavbarItemId(value: unknown): value is NavbarItemId {
  return typeof value === "string" && NAVBAR_MAP.has(value);
}

export function normalizeNavbarItems(value: unknown): NavbarItemId[] {
  if (!Array.isArray(value)) {
    return [...DEFAULT_NAVBAR_ITEMS];
  }
  const seen = new Set<NavbarItemId>();
  const result: NavbarItemId[] = [];
  for (const entry of value) {
    if (!isNavbarItemId(entry) || seen.has(entry)) continue;
    seen.add(entry);
    result.push(entry);
    if (result.length >= MAX_NAVBAR_ITEMS) break;
  }
  return result.length > 0 ? result : [...DEFAULT_NAVBAR_ITEMS];
}

export function toggleNavbarItem(items: readonly NavbarItemId[], id: NavbarItemId): NavbarItemId[] {
  const exists = items.includes(id);
  if (exists) {
    if (items.length <= 1) return [...items];
    return items.filter((item) => item !== id);
  }
  if (items.length >= MAX_NAVBAR_ITEMS) return [...items];
  return [...items, id];
}

export function moveNavbarItem(
  items: readonly NavbarItemId[],
  id: NavbarItemId,
  direction: "left" | "right",
): NavbarItemId[] {
  const index = items.indexOf(id);
  if (index < 0) return [...items];
  const target = direction === "left" ? index - 1 : index + 1;
  if (target < 0 || target >= items.length) return [...items];
  const next = [...items];
  const [moved] = next.splice(index, 1);
  if (!moved) return [...items];
  next.splice(target, 0, moved);
  return next;
}

export function resolveNavbarLinks(items: readonly NavbarItemId[]): NavbarCatalogItem[] {
  return normalizeNavbarItems(items)
    .map((id) => NAVBAR_MAP.get(id))
    .filter((item): item is NavbarCatalogItem => Boolean(item));
}
