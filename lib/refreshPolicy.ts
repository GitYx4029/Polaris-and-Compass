// Publication windows, not trading-session assumptions: margin and NAV can arrive
// after the close. First visits and explicit refreshes always fetch regardless.
export function shouldPollSnapshot(at = Date.now()): boolean {
  const china = new Date(at + 8 * 3600_000);
  const day = china.getUTCDay(), minute = china.getUTCHours() * 60 + china.getUTCMinutes();
  return day > 0 && day < 6 && minute >= 8 * 60 && minute <= 21 * 60;
}

export function startSnapshotPolling(refresh: () => Promise<void>): () => void {
  const run = () => {if (!document.hidden && shouldPollSnapshot()) void refresh();};
  const timer = setInterval(run, 15 * 60_000);
  document.addEventListener('visibilitychange', run);
  return () => {clearInterval(timer);document.removeEventListener('visibilitychange', run);};
}
