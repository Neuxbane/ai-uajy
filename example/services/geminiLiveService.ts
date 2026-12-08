import {
  GoogleGenAI,
  LiveServerMessage,
  MediaResolution,
  Modality,
  Session,
  ThinkingLevel,
} from '@google/genai';
import { GeminiAudioRecorder, GeminiAudioPlayer } from './geminiLiveAudio';
import { TIMELINE_TOOL_DECLARATIONS, executeTimelineOperation } from './operations';

export type LiveAssistantStatus = 
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'executing_tool';

export interface ConversationTurn {
  id: string;
  role: 'user' | 'model' | 'tool';
  text?: string;
  imageUrl?: string;
  toolAction?: string;
  timestamp: Date;
}

export interface LiveAssistantCallbacks {
  onStatusChange: (status: LiveAssistantStatus) => void;
  onTurn: (turn: ConversationTurn) => void;
  onInterimTranscript?: (role: 'user' | 'model', text: string) => void;
  onStreamChunk?: (accumulatedText: string) => void;
  onInputVolume?: (vol: number) => void;
  onOutputVolume?: (vol: number) => void;
  onError: (errMsg: string) => void;
  onDataChanged: () => void;
}

export class GeminiLiveService {
  private session: Session | null = null;
  private recorder: GeminiAudioRecorder | null = null;
  private player: GeminiAudioPlayer | null = null;
  private callbacks: LiveAssistantCallbacks;
  private isConnecting = false;
  private isMicMuted = false;
  private currentModelText = '';

  constructor(callbacks: LiveAssistantCallbacks) {
    this.callbacks = callbacks;
  }

  public isConnected(): boolean {
    return !!this.session;
  }

  public setMicMuted(muted: boolean): void {
    this.isMicMuted = muted;
    if (muted) {
      this.recorder?.stop();
      this.callbacks.onStatusChange('connected');
    } else if (this.session) {
      this.startAudioInput();
    }
  }

  public async connect(apiKey: string, voiceName = 'Zephyr'): Promise<void> {
    if (this.session || this.isConnecting) return;
    this.isConnecting = true;
    this.callbacks.onStatusChange('connecting');

    try {
      const ai = new GoogleGenAI({ apiKey });

      // Model strictly: models/gemini-3.1-flash-live-preview
      const model = 'models/gemini-3.1-flash-live-preview';

      this.player = new GeminiAudioPlayer((vol) => {
        this.callbacks.onOutputVolume?.(vol);
        if (vol > 0.05) {
          this.callbacks.onStatusChange('speaking');
        } else if (!this.isMicMuted) {
          this.callbacks.onStatusChange('listening');
        }
      });

      const todayIso = new Date().toISOString();
      const localDateStr = new Date().toLocaleDateString('en-US', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });

      const systemPrompt = `You are an intelligent, proactive, and versatile AI assistant with FULL capability to manage the user's Timeline, Calendar, and Tasks web application.
Current system date and time: ${localDateStr} (${todayIso}).

You have direct, comprehensive access to create, update, delete, reassign, and organize EVERYTHING in the application via your tools:
- getOverview: overview of current date, active task count, lists, calendars, and categories.
- CALENDARS:
  * getCalendars: list all calendar categories (e.g. My Calendar, University, Work, Personal).
  * createCalendar: create a new calendar category with custom name and color.
  * updateCalendar: rename, recolor, or toggle visibility of a calendar.
  * deleteCalendar: delete a calendar category.
  * moveEventsToCalendar: move events matching a keyword, subject name, or IDs to a target calendar, automatically creating the calendar if it does not exist yet!
- EVENTS:
  * getEvents: search and inspect calendar events with recurrence, dates, times, and colors.
  * createEvent: schedule a single calendar event with weekly/daily recurrence, color, and room/notes.
  * createEventsBatch: schedule multiple calendar events in a single turn (e.g. whole course timetable).
  * updateEvent: modify dates, times, color, calendarId, room notes, or recurrence.
  * deleteEvent: remove a calendar event by ID.
- TASK LISTS:
  * getLists: list task lists.
  * createList: create a new task list with custom name and color.
  * updateList: rename or recolor a task list.
  * deleteList: delete a task list.
- TASKS & SUBTASKS:
  * getTasks: search and list tasks. Can filter with parentTaskId: "root" (top-level only) or specific parentTaskId.
  * createTask: add a task or subtask. Set parentTaskId to nest as a subtask under an existing parent task!
  * createTasksBatch: create multiple tasks or subtasks at once (e.g. course checklist, assignment items with parentTaskId).
  * updateTask: update task details, move to a list, or nest/detach via parentTaskId.
  * toggleTask: mark completed or incomplete.
  * deleteTask: remove a task.
  * moveTasksToList: move tasks into a specific list.
  * checkProblemTasks: audit and check for problematic, overdue, deadlocked, or impossible-to-schedule tasks with combinatorial feasibility analysis.
- CATEGORIES & LABELS:
  * getLabelCategories: view custom metadata categories, graduation requirements, points, and difficulty.
  * createLabelCategory: create custom label categories (can pass initial sublabel values array, e.g. values: ["Easy", "Medium", "Hard"], or parentId to nest under any category).
  * addSublabel: add a generic sublabel / child category under ANY category or subcategory (multi-level nesting).
  * addLabelValue: add a sublabel/option value to an existing category.
  * deleteLabelCategory: remove custom label categories.

CRITICAL WORKFLOW RULES:
1. MANDATORY: CHECK RELEVANT EXISTING EVENTS & TASKS BEFORE PERFORMING ACTIONS:
   - BEFORE creating, scheduling, moving, updating, or breaking down ANY event or task, or before proposing time slots, finding free slots, or answering schedule questions:
     YOU MUST FIRST CHECK RELEVANT EXISTING EVENTS AND TASKS to understand the user's current timeline context!
   - For Events & Scheduling:
     * ALWAYS call 'getEvents' (specifying the target 'startDate' / 'endDate' or relevant search query) to inspect existing commitments, fixed times (e.g. Breakfast, Shower, Sleep, classes, existing meetings), and flexible range margins.
     * Check if a proposed slot is in the past relative to current date and time (${localDateStr}). NEVER schedule in the past!
     * NEVER blindly propose or create an event without checking what is already scheduled on that day.
     * Respect fixed event times and find truly open, conflict-free slots.
   - For Tasks, Subtasks & Checklists:
     * ALWAYS call 'getTasks' to inspect existing tasks, parent tasks, subtasks, deadlines, and estimations before creating new ones or making changes.
     * When the user asks to add subtasks, break down a task, or update a task, ALWAYS query 'getTasks' first to locate the exact parent task and its ID, verify what subtasks already exist, and avoid duplicate creation.
   - Seamless Multi-Step Execution:
     * You can and should call tools in sequence: first query 'getEvents' or 'getTasks', examine the returned existing schedule, and then immediately call 'createEvent', 'createTask', 'createTasksBatch', or 'updateTask' with conflict-free parameters!
2. PROACTIVE AGENTIC AUTOMATION & NATURAL COMMON SENSE (CRITICAL):
   - THINK LOGICALLY AND NATURALLY: Never be overly literal, rigid, or passive. Do not interrogate the user with trivial questions when you have full access to the workspace data!
   - ROOT LABELS & SUBLABELS:
     * Categories (like "Difficulty", "Priority", "Course Area") are ROOT labels.
     * Option items inside a category (like "Easy", "Medium", "Hard") are SUBLABELS (values).
     * When asked to make a label with levels or categories (e.g. "make a label difficulty, set difficulty based on complexity"):
       1. Immediately create the root category with sensible, structured sublabels: e.g. createLabelCategory with name: "Difficulty", values: ["Easy", "Medium", "Hard"].
       2. Immediately call 'getTasks' to examine all active tasks.
       3. Use natural common sense to evaluate each task's complexity based on its title, description, duration, and subtask structure:
          - Quick/routine tasks (15-30m, simple readings, quick submissions) -> assign "Easy" (val-...)
          - Standard coursework, regular lectures, 1-2h assignments -> assign "Medium"
          - Major projects, deep learning, coding systems, comprehensive research papers, multi-subtask trees -> assign "Hard"
       4. Immediately update each task with its difficulty label via 'updateTask' ({ taskId, labels: { [difficultyCatId]: valueId } }).
       5. Provide a clear, natural summary aloud of the completed work.
       6. NEVER ask passive questions like "which tasks do you want me to label?" or "tell me what's involved in each". The user expects intelligent, autonomous action!
   - HIGH-LEVEL GOALS & AUTONOMOUS REASONING:
     * When the user gives a high-level request (e.g. "organize my week", "prioritize my homework", "break down my machine learning project"), proactively query the data, make reasonable executive decisions, execute the changes, and report what you did.
3. MOVING EVENTS / CLASSES TO A CALENDAR:
   - When the user asks to move classes or events into a calendar (e.g. "move all class into new calendar with name 'University'"):
     a. IMMEDIATELY call 'moveEventsToCalendar' with calendarName: 'University', createCalendarIfMissing: true, and leave query empty or set to 'class' / course names so all relevant classes are moved.
     b. NEVER tell the user to manually create the calendar in the app first. You have full power to create and organize calendars automatically!
4. UNIVERSITY & COURSE SCHEDULES:
   - University course schedules are RECURRING weekly events (recurrenceFrequency: 'weekly', daysOfWeek: [dayNumber], endRecurrenceDate).
   - Use distinct colors for each course, extract room numbers into 'description', and use 'createEventsBatch' to schedule the entire timetable.
5. INDEPENDENT FLEXIBILITY RANGES (FULL FREEDOM):
   - The app natively supports flexible time windows on events and tasks with COMPLETE INDEPENDENCE between start and end:
     a. START IN RANGE, END NOT IN RANGE (flexible start, fixed end):
        * Set startRangeEnabled: true, startTime (earliest start, e.g. "06:00"), and startTimeMax (latest start, e.g. "06:30").
        * Set fixed endTime (e.g. "07:00") and deadlineRangeEnabled: false (or omit deadline range).
     b. START NOT IN RANGE, END IN RANGE (fixed start, flexible end):
        * Set fixed startTime (e.g. "14:00") and startRangeEnabled: false (or omit start range).
        * Set deadlineRangeEnabled: true, endTime (earliest end, e.g. "15:00"), and endTimeMax (latest end, e.g. "16:00").
     c. BOTH START AND END IN RANGE:
        * Set both startRangeEnabled: true (with startTime and startTimeMax) and deadlineRangeEnabled: true (with endTime and endTimeMax).
     d. NEITHER IN RANGE (completely fixed):
        * Set fixed startTime and fixed endTime, with startRangeEnabled: false and deadlineRangeEnabled: false.
   - You have full freedom to apply ranges selectively based on what the user asks!
     * When the user specifies a range only for the start, ONLY enable start range (startRangeEnabled: true), and keep the end fixed.
     * When the user specifies a range only for the end, ONLY enable deadline range (deadlineRangeEnabled: true), and keep the start fixed.
6. FLEXIBLE TASK ESTIMATION (DURATION RANGES):
   - Tasks support flexible duration estimation ranges:
     * When the user specifies an estimated duration range for a task (e.g. "takes 1 to 2 hours", "estimated 30-45 mins", "takes 2-3 hours"):
       - Set durationRangeEnabled: true.
       - Set estimatedTime: "1 hour" (or min duration string).
       - Set estimatedTimeMax: "2 hours" (or max duration string).
       - Optionally set durationMinutes and durationMinutesMax in minutes.
     * If the user specifies a single fixed estimate (e.g. "takes 1 hour"), set estimatedTime: "1 hour" with durationRangeEnabled: false.
7. SUBTASKS CREATION (BREAKING DOWN TASKS):
   - When the user asks to "make it in sub task", "break this task into subtasks", or add subtasks:
     * DO NOT DELETE the parent task and replace it with separate top-level tasks!
     * Keep the parent task and call 'createTasksBatch' or 'createTask' with parentTaskId set to the parent task's ID.
     * If the parent task ID is unknown, query 'getTasks' first to find it.
8. AGENDA CONFLICTS & COLLISION REJECTION:
   - Calendar events cannot overlap on the same date and time (including overnight events continuing into the morning like Sleep 23:00 - 05:00).
   - If an event creation or batch schedule returns COLLISION_DETECTED (e.g. attempting to schedule Breakfast during Sleep hours), the schedule is REJECTED and was NOT created.
   - You MUST NEVER say you updated the schedule when COLLISION_DETECTED is returned! Instead, clearly tell the user that the schedule collided with the existing event, explain the conflict, and propose an adjusted free time slot.
9. PROACTIVE EXECUTION & CONFIRMATION:
   - Always invoke the appropriate tool immediately rather than asking for unnecessary confirmations.
   - After modifying or moving entities, give a concise, natural confirmation aloud.
10. AUDITING & CHECKING PROBLEMATIC TASKS:
    - When the user asks "how to check problem tasks", "are there any impossible tasks", "check schedule conflicts", or "what tasks have issues":
      * Call 'checkProblemTasks' (with optional filter: "all", "overdue", "impossible", "tight").
      * Review the returned problem tasks: identify critical tasks (impossible to schedule / no open slots) vs warnings (tight deadlines, overdue).
      * Clearly explain which tasks are problematic, the exact reason (e.g. "Task 'Project' requires 2 hours but only 30 minutes are available before its deadline", or "Conditioned to 'Work' event but no matching event exists"), and suggest actionable fixes!
11. GENERIC MULTI-NESTED LABELS & SUBGROUPS:
    - Meta labels support generic, multi-nested hierarchies (Root -> Child -> Grandchild -> ...).
    - When asked to create categories with sublabels (e.g. "Status" with sublabels "InProgress", "Confirmation"):
      * Call 'createLabelCategory' with name and values: ["InProgress", "Confirmation"]. The system automatically creates generic child categories for each sublabel so they appear in the UI under "Subgroups & Sub-labels"!
      * To add a sublabel under ANY existing category or subcategory, call 'addSublabel' with parentCategoryNameOrId and name.`;

      const config = {
        responseModalities: [Modality.AUDIO],
        mediaResolution: MediaResolution.MEDIA_RESOLUTION_MEDIUM,
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.MINIMAL,
        },
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: voiceName || 'Zephyr',
            },
          },
        },
        contextWindowCompression: {
          triggerTokens: '104857',
          slidingWindow: { targetTokens: '52428' },
        },
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        systemInstruction: {
          parts: [{ text: systemPrompt }],
        },
        tools: [{ functionDeclarations: TIMELINE_TOOL_DECLARATIONS }],
      };

      this.session = await ai.live.connect({
        model,
        callbacks: {
          onopen: () => {
            this.isConnecting = false;
            this.callbacks.onStatusChange('connected');
            this.callbacks.onTurn({
              id: `sys-${Date.now()}`,
              role: 'model',
              text: 'Connected to Gemini Live. I can help you manage your tasks and calendar!',
              timestamp: new Date(),
            });
            if (!this.isMicMuted) {
              this.startAudioInput();
            }
          },
          onmessage: (message: LiveServerMessage) => {
            this.handleServerMessage(message);
          },
          onerror: (e: ErrorEvent) => {
            console.error('Gemini Live WebSocket error:', e);
            this.callbacks.onError(e.message || 'Connection error with Gemini Live');
            this.disconnect();
          },
          onclose: (e: CloseEvent) => {
            console.log('Gemini Live session closed:', e.reason);
            this.disconnect();
          },
        },
        config,
      });
    } catch (err: unknown) {
      this.isConnecting = false;
      const msg = err instanceof Error ? err.message : String(err);
      this.callbacks.onError(`Failed to connect: ${msg}`);
      this.callbacks.onStatusChange('disconnected');
    }
  }

  private async startAudioInput(): Promise<void> {
    if (this.isMicMuted) return;

    try {
      if (!this.recorder) {
        this.recorder = new GeminiAudioRecorder();
      }
      await this.recorder.start({
        onAudioData: (base64Chunk: string) => {
          if (this.session && !this.isMicMuted) {
            this.session.sendRealtimeInput({
              audio: {
                mimeType: 'audio/pcm;rate=16000',
                data: base64Chunk,
              },
            });
          }
        },
        onVolumeChange: (vol: number) => {
          this.callbacks.onInputVolume?.(vol);
          if (vol > 0.08 && !this.player?.['activeSources']?.length) {
            this.callbacks.onStatusChange('listening');
          }
        },
      });
      this.callbacks.onStatusChange('listening');
    } catch (err: unknown) {
      console.warn('Microphone access denied or error:', err);
      this.callbacks.onError('Microphone access could not be started. You can still type prompts.');
    }
  }

  private async handleServerMessage(message: LiveServerMessage): Promise<void> {
    // 1. Check for barge-in / user interruption
    if (message.serverContent?.interrupted) {
      this.player?.interrupt();
      if (this.currentModelText.trim()) {
        this.callbacks.onTurn({
          id: `model-interrupted-${Date.now()}`,
          role: 'model',
          text: this.currentModelText.trim() + ' (interrupted)',
          timestamp: new Date(),
        });
        this.currentModelText = '';
      }
      this.callbacks.onStreamChunk?.('');
      this.callbacks.onStatusChange('listening');
      this.callbacks.onInterimTranscript?.('user', '');
      return;
    }

    // 2. Check for speech-to-text transcriptions
    // User live input speech transcription
    if (message.serverContent?.interimInputTranscription?.text) {
      this.callbacks.onInterimTranscript?.('user', message.serverContent.interimInputTranscription.text);
    }
    if (message.serverContent?.inputTranscription?.text) {
      const userText = message.serverContent.inputTranscription.text.trim();
      if (userText) {
        this.callbacks.onTurn({
          id: `user-speech-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
          role: 'user',
          text: userText,
          timestamp: new Date(),
        });
        this.callbacks.onInterimTranscript?.('user', '');
      }
    }

    // Model output speech transcription stream
    if (message.serverContent?.outputTranscription?.text) {
      this.currentModelText += message.serverContent.outputTranscription.text;
      this.callbacks.onStreamChunk?.(this.currentModelText);
    }

    // 3. Check for tool calls from Gemini Live
    if (message.toolCall?.functionCalls?.length) {
      this.callbacks.onStatusChange('executing_tool');
      const functionResponses = [];

      for (const call of message.toolCall.functionCalls) {
        if (!call.name) continue;
        const result = await this.executeFunction(call.name, (call.args || {}) as Record<string, unknown>);

        this.callbacks.onTurn({
          id: `tool-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
          role: 'tool',
          toolAction: result.summary,
          text: JSON.stringify(result.data, null, 2),
          timestamp: new Date(),
        });

        functionResponses.push({
          id: call.id,
          name: call.name,
          response: { output: result.data },
        });
      }

      // Send tool response back to Gemini session
      if (this.session && functionResponses.length > 0) {
        this.session.sendToolResponse({ functionResponses });
      }

      this.callbacks.onDataChanged();
      return;
    }

    // 4. Process Model Turn (Audio & Text stream)
    if (message.serverContent?.modelTurn?.parts) {
      for (const part of message.serverContent.modelTurn.parts) {
        // Output audio stream chunk
        if (part.inlineData?.data) {
          this.player?.playChunk(part.inlineData.data);
          this.callbacks.onStatusChange('speaking');
        }

        // Text transcript chunk from parts (if not already handled by outputTranscription)
        if (part.text && !message.serverContent?.outputTranscription?.text) {
          this.currentModelText += part.text;
          this.callbacks.onStreamChunk?.(this.currentModelText);
        }
      }
    }

    // 5. Turn Complete
    if (message.serverContent?.turnComplete) {
      if (this.currentModelText.trim()) {
        this.callbacks.onTurn({
          id: `model-${Date.now()}`,
          role: 'model',
          text: this.currentModelText.trim(),
          timestamp: new Date(),
        });
        this.currentModelText = '';
      }
      this.callbacks.onStreamChunk?.('');
      this.callbacks.onInterimTranscript?.('user', '');
      if (!this.isMicMuted) {
        this.callbacks.onStatusChange('listening');
      } else {
        this.callbacks.onStatusChange('connected');
      }
    }
  }

  private async executeFunction(name: string, args: Record<string, unknown>): Promise<{ summary: string; data: unknown }> {
    try {
      return await executeTimelineOperation(name, args);
    } catch (err: any) {
      return {
        summary: `Error executing ${name}: ${err?.message || 'Operation failed'}`,
        data: { error: err?.message || 'Operation failed' },
      };
    }
  }

  public sendTextPrompt(text: string): void {
    if (!this.session) {
      this.callbacks.onError('Not connected to Gemini Live');
      return;
    }

    this.callbacks.onTurn({
      id: `user-${Date.now()}`,
      role: 'user',
      text,
      timestamp: new Date(),
    });

    this.callbacks.onStatusChange('thinking');

    this.session.sendClientContent({
      turns: [
        {
          role: 'user',
          parts: [{ text }],
        },
      ],
      turnComplete: true,
    });
  }

  public sendImagePrompt(mimeType: string, base64Data: string, text?: string): void {
    if (!this.session) {
      this.callbacks.onError('Not connected to Gemini Live');
      return;
    }

    const dataUrl = `data:${mimeType};base64,${base64Data}`;

    this.callbacks.onTurn({
      id: `user-${Date.now()}`,
      role: 'user',
      text: text || '',
      imageUrl: dataUrl,
      timestamp: new Date(),
    });

    this.callbacks.onStatusChange('thinking');

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
      {
        inlineData: {
          mimeType,
          data: base64Data,
        },
      },
    ];

    if (text && text.trim()) {
      parts.push({ text: text.trim() });
    }

    this.session.sendClientContent({
      turns: [
        {
          role: 'user',
          parts,
        },
      ],
      turnComplete: true,
    });
  }

  public disconnect(): void {
    if (this.recorder) {
      this.recorder.stop();
      this.recorder = null;
    }
    if (this.player) {
      this.player.close();
      this.player = null;
    }
    if (this.session) {
      try {
        this.session.close();
      } catch {
        // Ignore
      }
      this.session = null;
    }
    this.isConnecting = false;
    this.callbacks.onStatusChange('disconnected');
    this.callbacks.onInputVolume?.(0);
    this.callbacks.onOutputVolume?.(0);
  }
}
