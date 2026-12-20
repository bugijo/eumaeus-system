import { chmod, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

export interface StoredSession {
  apiUrl: string;
  email: string;
  refreshToken: string;
  savedAt: string;
}

export interface SessionStore {
  load(): Promise<StoredSession | null>;
  save(session: StoredSession): Promise<void>;
  clear(): Promise<void>;
}

export class FileSessionStore implements SessionStore {
  constructor(private readonly path: string) {}

  async load(): Promise<StoredSession | null> {
    try {
      const data = JSON.parse(await readFile(this.path, 'utf8'));
      return typeof data?.refreshToken === 'string' ? data : null;
    } catch {
      return null;
    }
  }

  async save(session: StoredSession): Promise<void> {
    await mkdir(dirname(this.path), { recursive: true, mode: 0o700 });
    await writeFile(this.path, JSON.stringify(session, null, 2), { mode: 0o600 });
    await chmod(this.path, 0o600);
  }

  async clear(): Promise<void> {
    await rm(this.path, { force: true });
  }
}

export class MemorySessionStore implements SessionStore {
  constructor(public session: StoredSession | null = null) {}
  async load() { return this.session; }
  async save(session: StoredSession) { this.session = session; }
  async clear() { this.session = null; }
}
