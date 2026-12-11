import { ApiError, GoogleGenAI, type Part } from "@google/genai";
import type { LlmClient, ToolResult } from "./llm";

const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const RETRY = { attempts: 4, initialDelay: 1, maxDelay: 6 };
const QUOTA_MESSAGE = "the free Gemini quota is used up for this minute. Wait a minute and try again.";

export function geminiFromEnv(): LlmClient {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("The server is missing GEMINI_API_KEY.");
  return geminiClient(apiKey, process.env.GEMINI_MODEL || DEFAULT_MODEL);
}

function geminiClient(apiKey: string, model: string): LlmClient {
  const ai = new GoogleGenAI({ apiKey, httpOptions: { retryOptions: RETRY } });
  return {
    startSession(system, tools) {
      const chat = ai.chats.create({
        model,
        config: {
          systemInstruction: system,
          tools: [
            {
              functionDeclarations: tools.map((tool) => ({
                name: tool.name,
                description: tool.description,
                parametersJsonSchema: tool.parameters,
              })),
            },
          ],
          thinkingConfig: { includeThoughts: true },
        },
      });
      return {
        async send(input) {
          const response = await chat
            .sendMessage({ message: typeof input === "string" ? input : toFunctionResponses(input) })
            .catch((error: unknown) => {
              throw error instanceof ApiError && error.status === 429 ? new Error(QUOTA_MESSAGE) : error;
            });
          const parts = response.candidates?.[0]?.content?.parts ?? [];
          return {
            thoughts: parts.flatMap((part) => (part.text ? [part.text] : [])),
            toolCalls: (response.functionCalls ?? []).map((call) => ({
              id: call.id,
              name: call.name ?? "",
              args: call.args ?? {},
            })),
          };
        },
      };
    },
  };
}

function toFunctionResponses(results: ToolResult[]): Part[] {
  return results.map(({ call, output }) => ({
    functionResponse: { id: call.id, name: call.name, response: { output } },
  }));
}
