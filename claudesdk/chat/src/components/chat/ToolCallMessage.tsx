import { Terminal, CheckCircle2, Loader2, Wrench } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import type { ToolCall } from '../../types/chat';

export function ToolCallMessage({ toolCall }: { toolCall: ToolCall }) {
  const isDone = toolCall.status === 'done';

  return (
    <Card className="my-4 border-border shadow-sm overflow-hidden text-sm max-w-3xl">
      <CardHeader className="bg-muted/50 border-b border-border py-2 px-4 flex flex-row items-center gap-2">
        <div className="flex items-center gap-2 flex-1">
          <Wrench className="w-4 h-4 text-muted-foreground" />
          <CardTitle className="text-sm font-semibold text-foreground font-mono tracking-tight">
            {toolCall.name}
          </CardTitle>
          <span className="text-muted-foreground text-xs">
            {toolCall.id.slice(0, 8)}...
          </span>
        </div>
        {isDone ? (
          <CheckCircle2 className="w-4 h-4 text-primary" />
        ) : (
          <Loader2 className="w-4 h-4 text-muted-foreground animate-spin" />
        )}
      </CardHeader>

      {isDone && toolCall.output && (
        <CardContent className="p-0 bg-card overflow-x-auto">
          <div className="flex items-center gap-2 bg-muted text-muted-foreground text-xs px-4 py-1.5 border-b border-border">
            <Terminal className="w-3 h-3" />
            <span>Output</span>
          </div>
          <pre className="p-4 text-foreground font-mono text-xs leading-relaxed whitespace-pre-wrap">
            {toolCall.output.trim() === '' ? '(empty)' : toolCall.output}
          </pre>
        </CardContent>
      )}
    </Card>
  );
}
