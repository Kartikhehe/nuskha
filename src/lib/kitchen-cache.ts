import type { Notebook } from "./view";

/**
 * Recipes saved on this device for cooking without a connection. Each is a
 * copy of the recipe with its photos inlined, kept in Cache Storage under
 * /kitchen/<id>.json. The recording is not saved.
 */
const CACHE = "nuskha-kitchen";
const keyOf = (id: string) => "/kitchen/" + encodeURIComponent(id) + ".json";
export type Saved = { savedAt: string; book: Notebook };

export const canSave = () =>
  typeof window !== "undefined" && "caches" in window;

async function inline(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw Error("A photo could not be saved.");
  const blob = await response.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function saveForKitchen(book: Notebook) {
  const images: Record<string, string> = {};
  for (const [key, url] of Object.entries(book.images))
    images[key] = await inline(url);
  const copy: Notebook = {
    ...book,
    images,
    video: undefined,
    captions: undefined,
    alignmentUrl: undefined,
    audio: undefined,
    hasShare: undefined,
    share: undefined,
  };
  const saved: Saved = { savedAt: new Date().toISOString(), book: copy };
  const cache = await caches.open(CACHE);
  await cache.put(
    keyOf(book.id),
    new Response(JSON.stringify(saved), {
      headers: { "Content-Type": "application/json" },
    }),
  );
  return saved;
}

export async function savedRecipe(id: string): Promise<Saved | undefined> {
  if (!canSave()) return undefined;
  const hit = await (await caches.open(CACHE)).match(keyOf(id));
  return hit ? ((await hit.json()) as Saved) : undefined;
}

export async function removeSaved(id: string) {
  if (canSave()) await (await caches.open(CACHE)).delete(keyOf(id));
}

export async function savedRecipes(): Promise<Saved[]> {
  if (!canSave()) return [];
  const cache = await caches.open(CACHE);
  const all = await Promise.all(
    (await cache.keys()).map(async (r) => {
      const hit = await cache.match(r);
      return hit ? ((await hit.json()) as Saved) : undefined;
    }),
  );
  return all
    .filter((s): s is Saved => !!s?.book?.doc)
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

/** Everything saved on this device goes when the person signs out. */
export async function clearKitchen() {
  if (canSave()) await caches.delete(CACHE);
}
