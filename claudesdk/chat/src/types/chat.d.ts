export interface ToolCall {
  id: string;
  name: string;
  input?: Record<string, any>;
  status: 'executing' | 'done' | 'error';
  output?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  toolCalls?: ToolCall[];
}

export interface ChatEvent {
  event: 'turn_start' | 'text_delta' | 'tool_call' | 'tool_executing' | 'tool_result' | 'done';
  text?: string;
  id?: string;
  name?: string;
  input?: Record<string, any>;
  output?: string;
  reason?: string;
}
