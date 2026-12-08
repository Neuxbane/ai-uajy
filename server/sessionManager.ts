import fs from 'node:fs';
import path from 'node:path';
import { CookieJar } from 'tough-cookie';
import { UAJYScraper } from './uajyScraper.js';

interface ActiveSession {
  username: string;
  fullName: string;
  scraper: UAJYScraper;
  lastActive: number;
}

interface PersistedSessionData {
  username: string;
  fullName: string;
  sesskey: string | null;
  lastActive: number;
  jarJson: unknown;
}

const SESSIONS_FILE = path.resolve(process.cwd(), '.uajy_sessions.json');

class SessionManager {
  private sessions = new Map<string, ActiveSession>();
  private isLoaded = false;

  private async loadFromFile(): Promise<void> {
    if (this.isLoaded) return;
    this.isLoaded = true;
    try {
      if (!fs.existsSync(SESSIONS_FILE)) return;
      const raw = fs.readFileSync(SESSIONS_FILE, 'utf-8');
      const data: Record<string, PersistedSessionData> = JSON.parse(raw);
      for (const [uname, item] of Object.entries(data)) {
        try {
          const jar = await CookieJar.deserialize(item.jarJson as any);
          const scraper = new UAJYScraper(item.username, '', jar);
          scraper.sesskey = item.sesskey;
          scraper.userFullName = item.fullName;
          this.sessions.set(uname.toLowerCase().trim(), {
            username: item.username,
            fullName: item.fullName,
            scraper,
            lastActive: item.lastActive || Date.now(),
          });
          console.log(`[SessionManager] Restored persisted session for ${item.username}`);
        } catch (e) {
          console.warn(`[SessionManager] Failed restoring session for ${uname}:`, e);
        }
      }
    } catch (err) {
      console.warn('[SessionManager] Error reading sessions file:', err);
    }
  }

  public async saveToFile(): Promise<void> {
    try {
      const data: Record<string, PersistedSessionData> = {};
      for (const [key, sess] of this.sessions.entries()) {
        data[key] = {
          username: sess.username,
          fullName: sess.fullName,
          sesskey: sess.scraper.sesskey,
          lastActive: sess.lastActive,
          jarJson: sess.scraper.getJar().toJSON(),
        };
      }
      fs.writeFileSync(SESSIONS_FILE, JSON.stringify(data, null, 2), 'utf-8');
    } catch (err) {
      console.warn('[SessionManager] Error saving sessions file:', err);
    }
  }

  public async registerSession(username: string, fullName: string, scraper: UAJYScraper): Promise<void> {
    await this.loadFromFile();
    console.log(`[SessionManager] Registered active session for ${username}`);
    this.sessions.set(username.toLowerCase().trim(), {
      username,
      fullName,
      scraper,
      lastActive: Date.now(),
    });
    await this.saveToFile();
  }

  public async getSession(username?: string): Promise<ActiveSession | undefined> {
    await this.loadFromFile();
    if (!username) {
      // Return the most recently active session if any
      const all = Array.from(this.sessions.values());
      if (all.length > 0) {
        return all.sort((a, b) => b.lastActive - a.lastActive)[0];
      }
      return undefined;
    }
    const session = this.sessions.get(username.toLowerCase().trim());
    if (session) {
      session.lastActive = Date.now();
    }
    return session;
  }

  public async removeSession(username: string): Promise<void> {
    await this.loadFromFile();
    this.sessions.delete(username.toLowerCase().trim());
    await this.saveToFile();
  }
}

export const sessionManager = new SessionManager();
