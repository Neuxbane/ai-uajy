import type http from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import {
  MediaResolution,
  Modality,
  ThinkingLevel,
  Type,
  type Content,
  type FunctionDeclaration,
  type FunctionResponse,
  type LiveServerMessage,
  type Schema,
  type Session,
} from '@google/genai';
import { getGeminiLiveClient, LIVE_MODEL_NAME } from './geminiClient.ts';

interface RawSchemaProperty {
  type?: unknown;
  description?: unknown;
  items?: RawSchemaProperty;
  properties?: Record<string, RawSchemaProperty>;
  required?: unknown;
}

interface RawFunctionDeclaration {
  name?: unknown;
  description?: unknown;
  parameters?: RawSchemaProperty;
}

interface ClientLiveMessage {
  type: 'setup' | 'realtimeInput' | 'clientContent' | 'toolResponse';
  apiKey?: unknown;
  voiceName?: unknown;
  systemPrompt?: unknown;
  functionDeclarations?: unknown;
  audio?: { mimeType?: unknown; data?: unknown };
  video?: { mimeType?: unknown; data?: unknown };
  turns?: Content[];
  turnComplete?: boolean;
  functionResponses?: FunctionResponse[];
}

const VALID_SCHEMA_TYPES = new Set<string>([
  Type.STRING,
  Type.NUMBER,
  Type.INTEGER,
  Type.BOOLEAN,
  Type.ARRAY,
  Type.OBJECT,
]);

function sanitizeSchema(raw: RawSchemaProperty | undefined, depth = 0): Schema | undefined {
  if (!raw || typeof raw !== 'object' || depth > 8) return undefined;

  const rawType = typeof raw.type === 'string' ? raw.type.toUpperCase() : Type.STRING;
  const type = (VALID_SCHEMA_TYPES.has(rawType) ? rawType : Type.STRING) as Type;

  const schema: Schema = { type };
  if (typeof raw.description === 'string' && raw.description.length > 0) {
    schema.description = raw.description.slice(0, 4000);
  }

  if (type === Type.ARRAY && raw.items && typeof raw.items === 'object') {
    const items = sanitizeSchema(raw.items, depth + 1);
    if (items) {
      schema.items = items;
    }
  }

  if (type === Type.OBJECT && raw.properties && typeof raw.properties === 'object') {
    const props: Record<string, Schema> = {};
    for (const [key, val] of Object.entries(raw.properties)) {
      if (typeof key === 'string' && key.length > 0 && key.length <= 128) {
        const sanitizedProp = sanitizeSchema(val, depth + 1);
        if (sanitizedProp) {
          props[key] = sanitizedProp;
        }
      }
    }
    schema.properties = props;

    if (Array.isArray(raw.required)) {
      const reqList = raw.required
        .filter((item): item is string => typeof item === 'string' && item in props)
        .slice(0, 64);
      if (reqList.length > 0) {
        schema.required = reqList;
      }
    }
  }

  return schema;
}

function sanitizeFunctionDeclarations(rawList: unknown): FunctionDeclaration[] {
  if (!Array.isArray(rawList)) return [];

  const result: FunctionDeclaration[] = [];
  const seen = new Set<string>();

  for (const item of rawList.slice(0, 200)) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as RawFunctionDeclaration;
    if (typeof raw.name !== 'string' || !/^[a-zA-Z0-9_.-]{1,128}$/.test(raw.name)) {
      continue;
    }
    if (seen.has(raw.name)) continue;
    seen.add(raw.name);

    const decl: FunctionDeclaration = {
      name: raw.name,
      description:
        typeof raw.description === 'string' ? raw.description.slice(0, 4000) : undefined,
    };

    if (raw.parameters && typeof raw.parameters === 'object') {
      const sanitizedParams = sanitizeSchema(
        { ...raw.parameters, type: Type.OBJECT },
        0
      );
      if (sanitizedParams) {
        decl.parameters = sanitizedParams;
      }
    }

    result.push(decl);
  }

  return result;
}

function sanitizeVoiceName(raw: unknown): string {
  if (typeof raw === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(raw.trim())) {
    return raw.trim();
  }
  return 'Zephyr';
}

export function attachGeminiLiveWebSocket(httpServer: http.Server): WebSocketServer {
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 16 * 1024 * 1024,
  });

  httpServer.on('upgrade', (req, socket, head) => {
    try {
      const pathname = new URL(req.url || '/', 'http://localhost').pathname;
      if (pathname === '/api/gemini/live') {
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit('connection', ws, req);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (clientWs: WebSocket) => {
    let session: Session | null = null;
    let isSetupStarted = false;
    let isClosed = false;
    let openedSent = false;

    const sendJson = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        try {
          clientWs.send(JSON.stringify(payload));
        } catch (err) {
          console.warn('[Gemini Live Proxy] Failed to send WS payload:', err);
        }
      }
    };

    const heartbeat = setInterval(() => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.ping();
      }
    }, 30000);

    const cleanup = () => {
      if (isClosed) return;
      isClosed = true;
      clearInterval(heartbeat);

      if (session) {
        const activeSession = session;
        session = null;
        try {
          activeSession.close();
        } catch {
          // Ignore already-closed session errors
        }
      }
    };

    clientWs.on('close', cleanup);
    clientWs.on('error', (err) => {
      console.warn('[Gemini Live Proxy] Client WS error:', err.message);
      cleanup();
    });

    clientWs.on('message', async (rawData) => {
      if (isClosed) return;

      let msg: ClientLiveMessage;
      try {
        msg = JSON.parse(rawData.toString()) as ClientLiveMessage;
      } catch {
        sendJson({ type: 'error', message: 'Invalid JSON payload sent to Live API proxy.' });
        return;
      }

      if (!msg || typeof msg.type !== 'string') return;

      switch (msg.type) {
        case 'setup': {
          if (isSetupStarted) return;
          isSetupStarted = true;

          try {
            const clientApiKey = typeof msg.apiKey === 'string' ? msg.apiKey : undefined;
            const liveAi = getGeminiLiveClient(clientApiKey);
            const voiceName = sanitizeVoiceName(msg.voiceName);
            const systemPrompt =
              typeof msg.systemPrompt === 'string' ? msg.systemPrompt.slice(0, 100000) : '';
            const functionDeclarations = sanitizeFunctionDeclarations(msg.functionDeclarations);

            const config = {
              responseModalities: [Modality.AUDIO],
              mediaResolution: MediaResolution.MEDIA_RESOLUTION_MEDIUM,
              temperature: 0.3,
              thinkingConfig: {
                thinkingLevel: ThinkingLevel.MINIMAL,
              },
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: {
                    voiceName,
                  },
                },
              },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              ...(systemPrompt
                ? {
                    systemInstruction: {
                      parts: [{ text: systemPrompt }],
                    },
                  }
                : {}),
              ...(functionDeclarations.length > 0
                ? { tools: [{ functionDeclarations }] }
                : {}),
            };

            const connectedSession = await liveAi.live.connect({
              model: LIVE_MODEL_NAME,
              config,
              callbacks: {
                onopen: () => {
                  if (!isClosed && !openedSent) {
                    openedSent = true;
                    sendJson({ type: 'open' });
                  }
                },
                onmessage: (message: LiveServerMessage) => {
                  if (!isClosed) {
                    sendJson({ type: 'serverMessage', message });
                  }
                },
                onerror: (e: unknown) => {
                  const errMsg =
                    (e as { message?: string })?.message ||
                    'Koneksi Gemini Live mengalami gangguan';
                  console.error('[Gemini Live Proxy] Upstream error:', errMsg);
                  if (!isClosed) {
                    sendJson({ type: 'error', message: errMsg });
                  }
                  cleanup();
                  if (clientWs.readyState === WebSocket.OPEN) {
                    clientWs.close(1011, 'Upstream Gemini Live error');
                  }
                },
                onclose: (e: { reason?: string; code?: number }) => {
                  if (!isClosed) {
                    sendJson({
                      type: 'close',
                      reason: e?.reason || '',
                      code: e?.code,
                    });
                  }
                  session = null;
                  cleanup();
                  if (clientWs.readyState === WebSocket.OPEN) {
                    clientWs.close(1000, 'Upstream Gemini Live session closed');
                  }
                },
              },
            });

            if (isClosed) {
              try {
                connectedSession.close();
              } catch {
                // Ignore
              }
              return;
            }

            session = connectedSession;
            if (!openedSent) {
              openedSent = true;
              sendJson({ type: 'open' });
            }
          } catch (err: unknown) {
            const errMsg = err instanceof Error ? err.message : String(err);
            let errorCode = 'CONNECTION_ERROR';
            if (errMsg.includes('GEMINI_API_KEY')) {
              errorCode = 'MISSING_API_KEY';
            } else if (errMsg.includes('API_KEY_INVALID') || errMsg.includes('PERMISSION_DENIED') || errMsg.includes('403')) {
              errorCode = 'AUTH_ERROR';
            } else if (errMsg.includes('RESOURCE_EXHAUSTED') || errMsg.includes('429')) {
              errorCode = 'QUOTA_ERROR';
            }
            console.error('[Gemini Live Proxy] Failed to connect:', errMsg);
            sendJson({
              type: 'error',
              code: errorCode,
              message: errMsg,
            });
            cleanup();
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.close(1011, 'Failed to connect to Gemini Live');
            }
          }
          break;
        }

        case 'realtimeInput': {
          if (!session) return;
          try {
            if (msg.audio && typeof msg.audio.data === 'string' && msg.audio.data.length > 0) {
              session.sendRealtimeInput({
                audio: {
                  mimeType:
                    typeof msg.audio.mimeType === 'string'
                      ? msg.audio.mimeType
                      : 'audio/pcm;rate=16000',
                  data: msg.audio.data,
                },
              });
            }
            if (msg.video && typeof msg.video.data === 'string' && msg.video.data.length > 0) {
              session.sendRealtimeInput({
                video: {
                  mimeType:
                    typeof msg.video.mimeType === 'string' ? msg.video.mimeType : 'image/jpeg',
                  data: msg.video.data,
                },
              });
            }
          } catch (err) {
            console.warn('[Gemini Live Proxy] Failed to forward realtimeInput:', err);
          }
          break;
        }

        case 'clientContent': {
          if (!session || !Array.isArray(msg.turns)) return;
          try {
            session.sendClientContent({
              turns: msg.turns,
              turnComplete: msg.turnComplete !== false,
            });
          } catch (err) {
            console.warn('[Gemini Live Proxy] Failed to forward clientContent:', err);
          }
          break;
        }

        case 'toolResponse': {
          if (!session || !Array.isArray(msg.functionResponses)) return;
          try {
            session.sendToolResponse({
              functionResponses: msg.functionResponses,
            });
          } catch (err) {
            console.warn('[Gemini Live Proxy] Failed to forward toolResponse:', err);
          }
          break;
        }
      }
    });
  });

  return wss;
}
