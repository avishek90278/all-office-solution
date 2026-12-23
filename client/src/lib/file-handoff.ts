"use client";

export interface RecentActivityItem {
  id: string;
  toolName: string;
  fileName: string;
  outputSize: number;
  timestamp: number;
  href: string;
}

const HISTORY_KEY = "alloffice_recent_activity_v1";
const MAX_HISTORY = 12;

let pendingHandoffFile: File | null = null;

export function setHandoffFile(file: File): void {
  pendingHandoffFile = file;
}

export function consumeHandoffFile(acceptPredicate?: (file: File) => boolean): File | null {
  if (!pendingHandoffFile) return null;
  if (acceptPredicate && !acceptPredicate(pendingHandoffFile)) return null;
  const file = pendingHandoffFile;
  pendingHandoffFile = null;
  return file;
}

export function recordActivity(entry: Omit<RecentActivityItem, "id" | "timestamp">): void {
  if (typeof window === "undefined") return;
  try {
    const existing = getRecentActivity();
    const next: RecentActivityItem[] = [
      {
        ...entry,
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: Date.now(),
      },
      ...existing,
    ].slice(0, MAX_HISTORY);
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export function getRecentActivity(): RecentActivityItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function clearRecentActivity(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(HISTORY_KEY);
  } catch {
    // ignore
  }
}
