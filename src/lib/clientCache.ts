"use client";

import { del, get, set } from "idb-keyval";
import type { PresentationDocument } from "@/types/presentation";

const DECK_KEY_PREFIX = "slidecraft:deck:";

export async function cacheDeckLocally(doc: PresentationDocument): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    await set(`${DECK_KEY_PREFIX}${doc.id}`, doc);
  } catch {
    // fallback quietly in private browsing if IndexedDB is restricted
  }
}

export async function readCachedDeck(
  id: string
): Promise<PresentationDocument | null> {
  if (typeof window === "undefined") return null;
  try {
    const found = await get<PresentationDocument>(`${DECK_KEY_PREFIX}${id}`);
    return found ?? null;
  } catch {
    return null;
  }
}

export async function removeCachedDeck(id: string): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    await del(`${DECK_KEY_PREFIX}${id}`);
  } catch {
    // ignore
  }
}
