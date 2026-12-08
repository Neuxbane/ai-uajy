import { GoogleGenAI } from '@google/genai';

export const LIVE_MODEL_NAME = 'models/gemini-3.1-flash-live-preview';

function resolveApiKey(apiKeyOverride?: string): string {
  const apiKey = apiKeyOverride?.trim() || process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is missing. Please enter your Gemini API key in Pengaturan AI & Suara.'
    );
  }
  return apiKey;
}

/**
 * Creates a server-side Gemini client using the caller's API key (or env fallback).
 */
export function getGeminiClient(apiKeyOverride?: string): GoogleGenAI {
  const apiKey = resolveApiKey(apiKeyOverride);
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

/**
 * Dedicated server-side Gemini Live client configured with apiVersion: "v1beta"
 * (required for BidiGenerateContent Live API sessions on @google/genai >= 3.x).
 */
export function getGeminiLiveClient(apiKeyOverride?: string): GoogleGenAI {
  const apiKey = resolveApiKey(apiKeyOverride);
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}
