import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export type Ticket = {
  id: string;
  user: string;
  type: string;
  details: string;
  created: string;
  resolution?: string;
  reviewer?: string;
};

export const folder = process.env.SDL_DATA_DIR || '.sdl-data';
const file = join(folder, 'requests.json');

export function tickets(): Ticket[] {
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
}

function save(items: Ticket[]) {
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  writeFileSync(file + '.tmp', JSON.stringify(items), { mode: 0o600 });
  renameSync(file + '.tmp', file);
}

export function openTicket(user: string, id: string, type: string, details: string) {
  const items = tickets();
  if (items.some(t => t.user === user && !t.resolution && t.type === type)) return false;
  save([...items, { user, id, type, details, created: new Date().toISOString() }]);
  return true;
}

export function closeTicket(id: string, reviewer: string, resolution: string) {
  const items = tickets();
  const ticket = items.find(t => t.id === id && !t.resolution);
  if (!ticket || ticket.user === reviewer) return false;
  ticket.resolution = resolution;
  ticket.reviewer = reviewer;
  save(items);
  return true;
}
