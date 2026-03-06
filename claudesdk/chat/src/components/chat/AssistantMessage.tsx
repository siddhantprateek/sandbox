import ReactMarkdown from 'react-markdown';
import { Avatar, AvatarFallback } from '../ui/avatar';
import { Bot } from 'lucide-react';

export function AssistantMessage({ text }: { text: string }) {
  return (
    <div className="flex gap-4 p-6 hover:bg-muted/30 rounded-xl border border-transparent transition-colors duration-200">
      <Avatar className="h-8 w-8 bg-secondary border border-border text-secondary-foreground shadow-sm">
        <AvatarFallback>
          <Bot className="w-4 h-4" />
        </AvatarFallback>
      </Avatar>
      <div className="flex-1 space-y-4 mt-1">
        <div className="prose prose-sm dark:prose-invert max-w-none 
                        prose-p:leading-relaxed prose-pre:bg-muted prose-pre:text-foreground
                        prose-code:bg-muted prose-code:text-foreground prose-code:px-1.5 prose-code:py-0.5 prose-code:rounded-md text-foreground">
          <ReactMarkdown>{text}</ReactMarkdown>
        </div>
      </div>
    </div>
  );
}
