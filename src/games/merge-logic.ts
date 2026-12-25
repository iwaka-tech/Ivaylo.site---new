export interface Tile { id: number; value: number; x: number; y: number; merged?: boolean }
export type Direction = 'left' | 'right' | 'up' | 'down';

export const SIZE = 4;
let nextId = 1;

export function addTile(tiles: Tile[], random = Math.random): Tile[] {
  const free: [number, number][] = [];
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    if (!tiles.some((t) => t.x === x && t.y === y)) free.push([x, y]);
  }
  if (!free.length) return tiles;
  const [x, y] = free[Math.floor(random() * free.length)];
  return [...tiles, { id: nextId++, value: random() < 0.9 ? 2 : 4, x, y }];
}

/** Slides everything one way. A tile merges at most once per move. */
export function move(tiles: Tile[], direction: Direction): { tiles: Tile[]; gained: number; moved: boolean } {
  const horizontal = direction === 'left' || direction === 'right';
  const backwards = direction === 'right' || direction === 'down';
  const result: Tile[] = [];
  let gained = 0, moved = false;
  for (let line = 0; line < SIZE; line++) {
    const along = (t: Tile) => (horizontal ? t.x : t.y);
    const row = tiles.filter((t) => (horizontal ? t.y : t.x) === line).sort((a, b) => (backwards ? along(b) - along(a) : along(a) - along(b)));
    const placed: Tile[] = [];
    for (const tile of row) {
      const previous = placed.at(-1);
      if (previous && previous.value === tile.value && !previous.merged) {
        // The moving tile stays, so it is seen sliding into place
        placed[placed.length - 1] = { ...tile, value: tile.value * 2, x: previous.x, y: previous.y, merged: true };
        gained += tile.value * 2;
        moved = true;
        continue;
      }
      const at = backwards ? SIZE - 1 - placed.length : placed.length;
      if (along(tile) !== at) moved = true;
      placed.push({ id: tile.id, value: tile.value, x: horizontal ? at : line, y: horizontal ? line : at });
    }
    result.push(...placed);
  }
  // A stable order keeps the elements in place, so the browser can animate them
  return { tiles: result.sort((a, b) => a.id - b.id), gained, moved };
}

export const canMove = (tiles: Tile[]) =>
  tiles.length < SIZE * SIZE || (['left', 'up'] as const).some((d) => move(tiles, d).moved);
