export interface ToolSpec {
  name: string;
  description: string;
  parameters: object;
}

export interface ToolCall {
  id?: string;
  name: string;
  args: Record<string, unknown>;
}

export interface ToolResult {
  call: ToolCall;
  output: unknown;
}

export interface LlmReply {
  thoughts: string[];
  toolCalls: ToolCall[];
}

export interface LlmSession {
  send(input: string | ToolResult[], signal?: AbortSignal): Promise<LlmReply>;
}

export interface LlmClient {
  startSession(system: string, tools: ToolSpec[]): LlmSession;
}
