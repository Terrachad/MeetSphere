/**
 * Who gets a tile when a call has more people than fit. Everyone keeps the tile they have; someone off
 * screen who speaks takes the tile of whoever on screen spoke longest ago, in that tile's place, so the
 * room never reshuffles. Everyone else is counted on a tile of their own.
 */
export function shownPeople(everyone: string[], room: number, lastSpoke: ReadonlyMap<string, number>, before: string[]): string[] {
  if (everyone.length <= room) return everyone;
  if (room <= 0) return [];
  const here = new Set(everyone);
  const spoke = (id: string) => lastSpoke.get(id) ?? 0;
  const shown = before.filter((id) => here.has(id)).slice(0, room);
  // Empty tiles go to whoever spoke last, then to whoever came first.
  const waiting = everyone.filter((id) => !shown.includes(id)).sort((a, b) => spoke(b) - spoke(a));
  while (shown.length < room) shown.push(waiting.shift()!);
  for (const id of waiting) {
    const quietest = shown.reduce((quiet, other) => (spoke(other) < spoke(quiet) ? other : quiet));
    if (spoke(id) <= spoke(quietest)) break;
    shown[shown.indexOf(quietest)] = id;
  }
  return shown;
}
