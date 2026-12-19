import { GoogleGenAI, type Part } from "@google/genai";
import type { LlmClient, ToolResult } from "./llm";

const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const RETRY = { attempts: 4, initialDelay: 1, maxDelay: 6 };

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
        async send(input, signal) {
          const response = await chat.sendMessage({
            message: typeof input === "string" ? input : toFunctionResponses(input),
            config: { abortSignal: signal },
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
