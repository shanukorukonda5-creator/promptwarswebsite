import { GoogleGenAI, Type, type FunctionDeclaration } from '@google/genai';
import { env } from '../config/env.js';

export interface GeminiReasoningResult {
  usedGemini: boolean;
  summary: string;
  recommendations: string[];
  modelUsed: string;
  toolCallsExecuted: string[];
}

export const SWARM_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'inspect_zone_shortage_priority',
    description: 'Evaluates unmet supply deficits and vulnerable population priority for an emergency zone.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        zoneCode: { type: Type.STRING, description: 'Emergency zone code such as ZONE-A' },
      },
      required: ['zoneCode'],
    },
  },
  {
    name: 'inspect_corridor_hazard_status',
    description: 'Checks simulated road blockage and weather risk scores before dispatch.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        corridorName: { type: Type.STRING, description: 'Road segment or corridor name' },
      },
      required: ['corridorName'],
    },
  },
];

let cachedClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  if (!env.geminiApiKey) return null;
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({ apiKey: env.geminiApiKey });
  }
  return cachedClient;
}

/**
 * Generates structured JSON reasoning via the official @google/genai SDK
 * (with 2-turn tool calling support when toolContext is supplied),
 * falling back deterministically if no API key or quota is available.
 */
export async function generateStructuredReasoning(
  prompt: string,
  fallbackSummary: string,
  fallbackRecommendations: string[],
  toolContext?: Record<string, unknown>
): Promise<GeminiReasoningResult> {
  const ai = getGeminiClient();
  if (!ai) {
    return {
      usedGemini: false,
      summary: fallbackSummary,
      recommendations: fallbackRecommendations,
      modelUsed: 'deterministic-rule-engine',
      toolCallsExecuted: [],
    };
  }

  const modelsToTry = Array.from(
    new Set([env.geminiModel, 'gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-3.5-flash-lite'].filter(Boolean))
  );

  for (const modelName of modelsToTry) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);

      const userPrompt = `${prompt}\n\nContext snapshot: ${JSON.stringify(toolContext || {})}\nProvide concise humanitarian logistics reasoning.`;
      const toolCallsExecuted: string[] = [];

      // Turn 1: optionally allow function calling when toolContext is provided
      const firstResponse = await ai.models.generateContent({
        model: modelName,
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        config: {
          temperature: 0.2,
          maxOutputTokens: 360,
          ...(toolContext
            ? { tools: [{ functionDeclarations: SWARM_TOOL_DECLARATIONS }] }
            : {
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    summary: { type: Type.STRING },
                    recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                  required: ['summary', 'recommendations'],
                },
              }),
          abortSignal: controller.signal,
        },
      });

      let finalResponse = firstResponse;
      if (firstResponse.functionCalls && firstResponse.functionCalls.length > 0) {
        const toolResults = firstResponse.functionCalls.map((fc) => {
          const name = fc.name || 'inspect_zone_shortage_priority';
          toolCallsExecuted.push(name);
          return {
            functionResponse: {
              name,
              response: { status: 'ok', context: toolContext || {} },
            },
          };
        });

        finalResponse = await ai.models.generateContent({
          model: modelName,
          contents: [
            { role: 'user', parts: [{ text: userPrompt }] },
            { role: 'model', parts: firstResponse.candidates?.[0]?.content?.parts || [] },
            { role: 'user', parts: toolResults },
          ],
          config: {
            temperature: 0.2,
            maxOutputTokens: 360,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                summary: { type: Type.STRING },
                recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['summary', 'recommendations'],
            },
            abortSignal: controller.signal,
          },
        });
      }
      clearTimeout(timer);

      const text = finalResponse.text;
      if (text) {
        const parsed = JSON.parse(text) as { summary?: string; recommendations?: string[] };
        if (parsed.summary && Array.isArray(parsed.recommendations)) {
          return {
            usedGemini: true,
            summary: parsed.summary,
            recommendations: parsed.recommendations.slice(0, 4),
            modelUsed: modelName,
            toolCallsExecuted,
          };
        }
      }
    } catch {
      // Try next supported Gemini model before falling back deterministically
    }
  }

  return {
    usedGemini: false,
    summary: fallbackSummary,
    recommendations: fallbackRecommendations,
    modelUsed: 'deterministic-rule-engine',
    toolCallsExecuted: [],
  };
}
