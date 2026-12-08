/**
 * AI Reminder & Asynchronous Wait Engine
 * 
 * Provides:
 * - wait(seconds, reason): Non-blocking timer with status logic to confirm return
 * - waitUntil(datetime, reason): Schedules reminder until specific target time
 * - Browser audio notification & Desktop notification support
 * - IndexedDB persistence & active countdown tracking
 */

import { chatDB, type DBReminder } from './db';

export interface ActiveWaitItem {
  id: string;
  title: string;
  reason?: string;
  targetTimestamp: number;
  durationSeconds: number;
  completed: boolean;
  createdAt: number;
}

export type ReminderListener = (item: ActiveWaitItem) => void;

class ReminderService {
  private activeTimers = new Map<string, number>();
  private listeners: ReminderListener[] = [];

  constructor() {
    this.restorePendingReminders();
  }

  public onReminderTriggered(fn: ReminderListener): () => void {
    this.listeners.push(fn);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== fn);
    };
  }

  private notifyListeners(item: ActiveWaitItem): void {
    this.playChime();
    this.showDesktopNotification(item.title, item.reason || 'Waktu pengingat telah tiba!');
    for (const listener of this.listeners) {
      try {
        listener(item);
      } catch (err) {
        console.warn('Listener error in reminderService:', err);
      }
    }
  }

  // Restore pending reminders from IndexedDB on startup
  private async restorePendingReminders(): Promise<void> {
    try {
      const list = await chatDB.getReminders();
      const now = Date.now();
      for (const rem of list) {
        if (!rem.completed) {
          const remainingMs = Math.max(100, rem.triggerAt - now);
          this.scheduleInternalTimer({
            id: rem.id,
            title: rem.title,
            reason: rem.description,
            targetTimestamp: rem.triggerAt,
            durationSeconds: Math.round(remainingMs / 1000),
            completed: false,
            createdAt: rem.createdAt,
          }, remainingMs);
        }
      }
    } catch (err) {
      console.warn('Failed restoring reminders:', err);
    }
  }

  // --- CORE AI WAIT TOOLS ---

  /**
   * wait(seconds, reason):
   * Non-blocking wait logic. Evaluates readiness to return immediately with timer status.
   */
  public async scheduleWait(
    seconds: number,
    reason = 'Pengingat timer'
  ): Promise<{
    readyToReturn: boolean;
    reminderId: string;
    targetTime: string;
    remainingSeconds: number;
    message: string;
  }> {
    const validSec = Math.max(1, Math.round(Number(seconds) || 10));
    const now = Date.now();
    const targetMs = now + validSec * 1000;
    const reminderId = `wait-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;

    const item: ActiveWaitItem = {
      id: reminderId,
      title: `Timer: ${validSec} Detik`,
      reason,
      targetTimestamp: targetMs,
      durationSeconds: validSec,
      completed: false,
      createdAt: now,
    };

    // Save to IndexedDB
    const dbRem: DBReminder = {
      id: reminderId,
      title: item.title,
      description: item.reason,
      triggerAt: item.targetTimestamp,
      completed: false,
      createdAt: item.createdAt,
    };
    await chatDB.saveReminder(dbRem);

    // Schedule background trigger
    this.scheduleInternalTimer(item, validSec * 1000);

    return {
      readyToReturn: true,
      reminderId,
      targetTime: new Date(targetMs).toISOString(),
      remainingSeconds: validSec,
      message: `Timer ${validSec} detik dijadwalkan untuk "${reason}". Fungsi telah siap untuk kembali dan sistem akan memberi peringatan saat waktu tercapai.`,
    };
  }

  /**
   * waitUntil(datetime, reason):
   * Parses ISO or clock format and schedules reminder.
   */
  public async scheduleWaitUntil(
    targetDateTimeStr: string,
    reason = 'Pengingat waktu'
  ): Promise<{
    readyToReturn: boolean;
    reminderId: string;
    targetTime: string;
    remainingSeconds: number;
    message: string;
  }> {
    let targetMs = Date.parse(targetDateTimeStr);

    // If only time was provided (e.g. "17:30" or "17:30:00")
    if (isNaN(targetMs)) {
      const timeMatch = targetDateTimeStr.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
      if (timeMatch) {
        const d = new Date();
        d.setHours(parseInt(timeMatch[1], 10), parseInt(timeMatch[2], 10), parseInt(timeMatch[3] || '0', 10), 0);
        if (d.getTime() <= Date.now()) {
          // Add 1 day if time has already passed today
          d.setDate(d.getDate() + 1);
        }
        targetMs = d.getTime();
      } else {
        // Fallback default 5 minutes
        targetMs = Date.now() + 300 * 1000;
      }
    }

    const now = Date.now();
    const remainingMs = Math.max(1000, targetMs - now);
    const remainingSec = Math.round(remainingMs / 1000);
    const reminderId = `waituntil-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;

    const item: ActiveWaitItem = {
      id: reminderId,
      title: `Pengingat: ${new Date(targetMs).toLocaleTimeString()}`,
      reason,
      targetTimestamp: targetMs,
      durationSeconds: remainingSec,
      completed: false,
      createdAt: now,
    };

    const dbRem: DBReminder = {
      id: reminderId,
      title: item.title,
      description: item.reason,
      triggerAt: item.targetTimestamp,
      completed: false,
      createdAt: item.createdAt,
    };
    await chatDB.saveReminder(dbRem);

    this.scheduleInternalTimer(item, remainingMs);

    return {
      readyToReturn: true,
      reminderId,
      targetTime: new Date(targetMs).toISOString(),
      remainingSeconds: remainingSec,
      message: `Pengingat diatur hingga ${new Date(targetMs).toLocaleString()} (${remainingSec} detik lagi). Fungsi telah aman untuk kembali dan timer berjalan di latar belakang.`,
    };
  }

  private scheduleInternalTimer(item: ActiveWaitItem, delayMs: number): void {
    if (this.activeTimers.has(item.id)) {
      clearTimeout(this.activeTimers.get(item.id));
    }

    const timerId = window.setTimeout(async () => {
      this.activeTimers.delete(item.id);
      item.completed = true;

      // Update in DB
      try {
        await chatDB.saveReminder({
          id: item.id,
          title: item.title,
          description: item.reason,
          triggerAt: item.targetTimestamp,
          completed: true,
          createdAt: item.createdAt,
        });
      } catch {}

      this.notifyListeners(item);
    }, delayMs);

    this.activeTimers.set(item.id, timerId);
  }

  public async getReminders(): Promise<DBReminder[]> {
    return await chatDB.getReminders();
  }

  public async deleteReminder(id: string): Promise<void> {
    if (this.activeTimers.has(id)) {
      clearTimeout(this.activeTimers.get(id));
      this.activeTimers.delete(id);
    }
    await chatDB.deleteReminder(id);
  }

  public async cancelReminder(id: string): Promise<void> {
    await this.deleteReminder(id);
  }

  // --- AUDIO & WEB NOTIFICATION ---

  public playAlarmChime(): void {
    this.playChime();
  }

  public playChime(): void {
    if (typeof window === 'undefined') return;
    try {
      const audioCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, audioCtx.currentTime); // D5
      osc.frequency.setValueAtTime(880, audioCtx.currentTime + 0.15); // A5

      gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.8);

      osc.connect(gain);
      gain.connect(audioCtx.destination);

      osc.start();
      osc.stop(audioCtx.currentTime + 0.8);
    } catch {}
  }

  public async requestNotificationPermission(): Promise<boolean> {
    if (typeof window === 'undefined' || !('Notification' in window)) return false;
    if (Notification.permission === 'granted') return true;
    if (Notification.permission !== 'denied') {
      const perm = await Notification.requestPermission();
      return perm === 'granted';
    }
    return false;
  }

  private showDesktopNotification(title: string, body: string): void {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission === 'granted') {
      try {
        new Notification(title, {
          body,
          icon: '/favicon.svg',
        });
      } catch {}
    }
  }
}

export const reminderService = new ReminderService();
