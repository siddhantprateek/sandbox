import { Avatar, AvatarFallback } from '../ui/avatar';

export function UserMessage({ text }: { text: string }) {
  return (
    <div className="flex gap-4 p-6 bg-muted/30 rounded-xl border border-border">
      <Avatar className="h-8 w-8 bg-primary/10 text-primary shadow-sm">
        <AvatarFallback>U</AvatarFallback>
      </Avatar>
      <div className="flex-1 mt-1">
        <div className="prose prose-sm dark:prose-invert max-w-none font-medium text-foreground break-words whitespace-pre-wrap">
          {text}
        </div>
      </div>
    </div>
  );
}
