import type { Grain } from "./arm";

export type MergeItem = { sourceIndex: number; existingActionId: string | null; text: string; proposedGrain: Grain };
export type MergeResult = { items: MergeItem[] };

/** Read the first contiguous numbered list and ignore surrounding prose. */
export function parseActionList(raw: string): string[] {
  const items: string[] = [];
  let nextNumber: number | null = null;
  for (const line of raw.replace(/\r\n?/g, "\n").split("\n")) {
    const numbered = line.match(/^ {0,3}(\d{1,3})[.)]\s+(.+)$/);
    if (nextNumber === null) {
      if (numbered) { items.push(numbered[2].trim()); nextNumber = Number(numbered[1]) + 1; }
      continue;
    }
    if (numbered) {
      if (Number(numbered[1]) !== nextNumber) break;
      items.push(numbered[2].trim()); nextNumber++;
    } else if (/^\s{3,}\S/.test(line) && items.length) {
      items[items.length - 1] += ` ${line.trim()}`;
    } else if (line.trim()) {
      break;
    }
  }
  return items.filter(Boolean);
}

export function validateMergeResult(input: unknown, sourceItems: string[], existingIds: string[]): input is MergeResult {
  if (!input || typeof input !== "object" || !Array.isArray((input as MergeResult).items)) return false;
  const items = (input as MergeResult).items;
  if (items.length !== sourceItems.length) return false;
  const seen = new Set<number>();
  const newTexts = new Set<string>();
  for (const item of items) {
    if (!item || !Number.isInteger(item.sourceIndex) || item.sourceIndex < 0 || item.sourceIndex >= sourceItems.length || seen.has(item.sourceIndex) || typeof item.text !== "string" || !item.text.trim() || !["coarse", "fine"].includes(item.proposedGrain)) return false;
    if (item.existingActionId !== null && !existingIds.includes(item.existingActionId)) return false;
    if (item.existingActionId === null) {
      const normalized = item.text.trim().toLocaleLowerCase();
      if (newTexts.has(normalized)) return false;
      newTexts.add(normalized);
    }
    seen.add(item.sourceIndex);
  }
  return true;
}
