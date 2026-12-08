import { GoogleGenAI } from '@google/genai';

export const LIVE_MODEL_NAME = 'models/gemini-3.1-flash-live-preview';

let sharedAi: GoogleGenAI | null = null;
let sharedLiveAi: GoogleGenAI | null = null;
let cachedApiKey: string | undefined;

function getServerApiKey(): string {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Please configure your API key in Settings > Secrets.'
    );
  }
  return apiKey;
}

/**
 * Shared server-side Gemini client for standard API calls.
 */
export function getGeminiClient(): GoogleGenAI {
  const apiKey = getServerApiKey();
  if (!sharedAi || cachedApiKey !== apiKey) {
    cachedApiKey = apiKey;
    sharedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    sharedLiveAi = null;
  }
  return sharedAi;
}

/**
 * Dedicated server-side Gemini Live client configured with apiVersion: "v1beta"
 * (required for BidiGenerateContent Live API sessions on @google/genai >= 3.x).
 */
export function getGeminiLiveClient(): GoogleGenAI {
  const apiKey = getServerApiKey();
  if (!sharedLiveAi || cachedApiKey !== apiKey) {
    cachedApiKey = apiKey;
    sharedLiveAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return sharedLiveAi;
}
