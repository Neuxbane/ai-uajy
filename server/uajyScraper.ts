import axios, { type AxiosInstance } from 'axios';
import { wrapper } from 'axios-cookiejar-support';
import { CookieJar } from 'tough-cookie';
import * as cheerio from 'cheerio';

export class UAJYScraper {
  private username: string;
  private password: string;
  private jar: CookieJar;
  private client: AxiosInstance;
  public sesskey: string | null = null;
  public userFullName: string | null = null;

  constructor(username: string, password: string = '', jar?: CookieJar) {
    this.username = username;
    this.password = password;
    this.jar = jar || new CookieJar();
    this.client = wrapper(axios.create({ jar: this.jar, withCredentials: true, timeout: 15000 }));
  }

  public getClient(): AxiosInstance {
    return this.client;
  }

  public getJar(): CookieJar {
    return this.jar;
  }

  public async getMoodleCookieHeader(url: string = 'https://kuliah.uajy.ac.id/my/'): Promise<string> {
    return await this.jar.getCookieString(url);
  }

  /** Normalize a scraped name: collapse whitespace and strip trailing separators/punctuation. */
  private cleanFullName(name: string): string {
    return (name || '')
      .replace(/\s+/g, ' ')
      .replace(/[\s.,;:|·•-]+$/g, '')
      .trim();
  }

  async login(): Promise<{ username: string; fullName: string; sesskey: string | null }> {
    console.log(`[UAJY Scraper] Logging in user: ${this.username}`);
    const res = await this.client.get('https://kuliah.uajy.ac.id/login/index.php');
    const $ = cheerio.load(res.data);
    const logintoken = $('input[name="logintoken"]').val() as string;

    if (!logintoken) {
      throw new Error('Unable to find logintoken on kuliah.uajy.ac.id');
    }

    await this.client.post(
      'https://kuliah.uajy.ac.id/login/index.php',
      new URLSearchParams({
        logintoken,
        username: this.username,
        password: this.password,
      }).toString(),
      { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
    );

    const dashboard = await this.client.get('https://kuliah.uajy.ac.id/my/');
    if (
      dashboard.data.includes('login/index.php') ||
      (dashboard.request?.res?.responseUrl && dashboard.request.res.responseUrl.includes('login/index.php'))
    ) {
      throw new Error('Login failed: Invalid credentials or token on kuliah.uajy.ac.id');
    }

    this.sesskey = dashboard.data.match(/sesskey":"([^"]+)"/)?.[1] || null;

    // Try to extract the user's full name from the profile/dashboard header.
    // Moodle renders it in several possible places depending on theme/version.
    const $dash = cheerio.load(dashboard.data);
    const rawCandidates = [
      $dash('.usermenu .usertext').first().text(),
      $dash('.userbutton .usertext').first().text(),
      $dash('.usertext').first().text(),
      $dash('.usermenu a[href*="user/profile.php"]').first().text(),
      $dash('.logininfo a[href*="user/profile.php"]').first().text(),
    ];
    const extractedName = rawCandidates
      .map((candidate) => this.cleanFullName(candidate))
      .find(
        (candidate) =>
          candidate.length > 1 &&
          !/^(login|log in|log out|logout|profile|profil)$/i.test(candidate)
      );
    if (extractedName) {
      this.userFullName = extractedName;
    }

    console.log(`[UAJY Scraper] Login successful: ${this.username}, sesskey: ${this.sesskey}, name: ${this.userFullName}`);
    return {
      username: this.username,
      fullName: this.userFullName || this.username,
      sesskey: this.sesskey,
    };
  }

  async getCourses(): Promise<Array<{ name: string; id: string; url?: string }>> {
    try {
      const res = await this.client.get('https://kuliah.uajy.ac.id/my/');
      if (res.data.includes('login/index.php')) {
        return [];
      }
      const $ = cheerio.load(res.data);
      const courses: Array<{ name: string; id: string; url?: string }> = [];
      $('a[href*="course/view.php"]').each((_, el) => {
        const name = $(el).text().trim();
        const url = $(el).attr('href');
        const idMatch = url?.match(/id=(\d+)/);
        const id = idMatch ? idMatch[1] : null;
        if (id && name && name.length > 3) {
          courses.push({ name, id, url });
        }
      });
      // Deduplicate
      return [...new Map(courses.map((item) => [item.id, item])).values()];
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn('[UAJY Scraper] Error fetching courses:', msg);
      return [];
    }
  }

  async getTasks(): Promise<Array<{ name: string; due: string; url?: string; courseId?: string; courseName?: string }>> {
    try {
      if (!this.sesskey) return [];
      const url = `https://kuliah.uajy.ac.id/lib/ajax/service.php?sesskey=${this.sesskey}&info=core_calendar_get_action_events_by_timesort`;
      const res = await this.client.post(url, [
        {
          index: 0,
          methodname: 'core_calendar_get_action_events_by_timesort',
          args: { limitnum: 20, timesortfrom: 0, limittononsuspendedevents: true },
        },
      ]);

      if (!res.data || !res.data[0] || !res.data[0].data) return [];

      return res.data[0].data.events.map((e: { name: string; formattedtime: string; url?: string; action?: { url?: string }; courseid?: string; course?: { fullname?: string } }) => {
        let taskUrl = e.action?.url || e.url;
        if (taskUrl && taskUrl.startsWith('/')) {
          taskUrl = 'https://kuliah.uajy.ac.id' + taskUrl;
        }
        return {
          name: e.name,
          due: e.formattedtime,
          url: taskUrl || (e.courseid ? `https://kuliah.uajy.ac.id/course/view.php?id=${e.courseid}` : undefined),
          courseId: e.courseid,
          courseName: e.course?.fullname,
        };
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn('[UAJY Scraper] Error fetching tasks:', msg);
      return [];
    }
  }
}
