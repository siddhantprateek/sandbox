import { fetchEventSource } from '@microsoft/fetch-event-source';
import type { ChatEvent, ChatMessage, ToolCall } from '../types/chat';

export const BASE_URL = '/api';

export async function sendChatMessage(
  prompt: string,
  workspaceId: string,
  onUpdate: (message: Partial<ChatMessage>) => void,
  onComplete: () => void,
  onError: (error: Error) => void
) {
  let text = '';
  let toolCalls: ToolCall[] = [];

  try {
    await fetchEventSource(`${BASE_URL}/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'text/event-stream'
      },
      body: JSON.stringify({ prompt, workspace_id: workspaceId }),
      onmessage(ev) {
        if (!ev.data) return;

        const data = JSON.parse(ev.data) as ChatEvent;

        if (data.event === 'text_delta' && data.text) {
          text += data.text;
          onUpdate({ text, toolCalls });
        } else if (data.event === 'tool_executing') {
          toolCalls = [
            ...toolCalls,
            { id: data.id!, name: data.name!, status: 'executing' }
          ];
          onUpdate({ text, toolCalls });
        } else if (data.event === 'tool_result') {
          toolCalls = toolCalls.map(tc => {
            if (tc.id === data.id) {
              return { ...tc, status: 'done', output: data.output };
            }
            return tc;
          });
          onUpdate({ text, toolCalls });
        } else if (data.event === 'done') {
          // Stream completed gracefully
        }
      },
      onerror(err) {
        onError(err);
        throw err; // Stop retrying on error
      },
      onclose() {
        onComplete();
      }
    });
  } catch (error: any) {
    onError(error);
  }
}
