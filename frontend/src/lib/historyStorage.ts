export interface HistoryRun {
  id:          string;
  timestamp:   number;
  appName:     string;
  category:    string;
  rating:      number;
  label:       string;
  confidence:  number;
  screenshots: number;
  appMetadata: Record<string, string>;
  mlResult:    any;
  fileNames:   string[];
}

const KEY      = "uirate_history";
const MAX_RUNS = 20;

export function saveRun(run: HistoryRun): void {
  const updated = [run, ...getRuns()].slice(0, MAX_RUNS);
  localStorage.setItem(KEY, JSON.stringify(updated));
}

export function getRuns(): HistoryRun[] {
  try { return JSON.parse(localStorage.getItem(KEY) || "[]"); }
  catch { return []; }
}

export function deleteRun(id: string): void {
  localStorage.setItem(KEY, JSON.stringify(getRuns().filter((r) => r.id !== id)));
}

export function clearHistory(): void {
  localStorage.removeItem(KEY);
}
