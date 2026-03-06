import { AssistantMessage } from './AssistantMessage';
import { UserMessage } from './UserMessage';
import { ToolCallMessage } from './ToolCallMessage';
import type { ChatMessage } from '../../types/chat';

export function Message({ message }: { message: ChatMessage }) {
  if (message.role === 'user') {
    return <UserMessage text={message.text} />;
  }

  return (
    <div className="flex flex-col">
      <AssistantMessage text={message.text} />

      {message.toolCalls && message.toolCalls.length > 0 && (
        <div className="px-16 pb-4 pt-2">
          {message.toolCalls.map((tc) => (
            <ToolCallMessage key={tc.id} toolCall={tc} />
          ))}
        </div>
      )}
    </div>
  );
}
