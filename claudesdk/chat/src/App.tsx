import { useState, useRef, useEffect } from 'react';
import { Send, Loader2, Briefcase, Settings, Menu, Trash2 } from 'lucide-react';
import { Button } from './components/ui/button';
import { ScrollArea } from './components/ui/scroll-area';
import { Message } from './components/chat/Message';
import { sendChatMessage } from './lib/chat.api';
import type { ChatMessage } from './types/chat';
import { ThemeToggle } from './components/ThemeToggle';
import { useWorkspace } from './contexts/WorkspaceContext';
import { SetupDialog } from './components/chat/SetupDialog';
import { CreateWorkspaceDialog } from './components/chat/CreateWorkspaceDialog';
import { FileTreeDrawer } from './components/chat/FileTreeDrawer';

export default function App() {
  const { workspaces, activeWorkspaceId, setActiveWorkspaceId, deleteWorkspace } = useWorkspace();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom of chat
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isGenerating) return;

    const userPrompt = input;
    setInput('');
    setIsGenerating(true);

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      text: userPrompt,
    };

    const assistantMsgId = crypto.randomUUID();
    const assistantMsg: ChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      text: '',
      toolCalls: [],
    };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);

    await sendChatMessage(
      userPrompt,
      activeWorkspaceId || "default",
      (partial: Partial<ChatMessage>) => {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? { ...m, ...partial }
              : m
          )
        );
      },
      () => {
        setIsGenerating(false);
      },
      (error: Error) => {
        console.error("Chat Error:", error);
        setIsGenerating(false);
      }
    );
  };

  return (
    <div className="flex h-screen w-full bg-background text-foreground overflow-hidden">
      <SetupDialog />

      {/* Sidebar */}
      <div className="w-64 border-r border-border bg-sidebar text-sidebar-foreground flex-col hidden md:flex shrink-0">
        <div className="h-[73px] px-4 border-b border-sidebar-border flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 font-semibold text-lg text-sidebar-primary">
            <Briefcase className="w-5 h-5" />
            <span>Workspace</span>
          </div>
          <ThemeToggle />
        </div>

        <ScrollArea className="flex-1">
          <div className="p-4 space-y-6">
            <div>
              <CreateWorkspaceDialog />
            </div>

            <div>
              <h3 className="text-xs font-semibold text-sidebar-foreground/50 uppercase tracking-wider mb-3 px-2">Workspaces</h3>
              <div className="space-y-1">
                {workspaces.map((ws) => (
                  <div key={ws.id} className="flex group relative items-center">
                    <Button
                      variant={ws.id === activeWorkspaceId ? "secondary" : "ghost"}
                      onClick={() => setActiveWorkspaceId(ws.id)}
                      className="w-full justify-start gap-2 text-sm font-normal text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground pr-10"
                    >
                      <Briefcase className="w-4 h-4" />
                      <span className="truncate">{ws.name}</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (confirm(`Are you sure you want to delete workspace "${ws.name}"?`)) {
                          deleteWorkspace(ws.id);
                        }
                      }}
                      className="absolute right-1 w-8 h-8 opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-opacity"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </ScrollArea>

        <div className="p-4 border-t border-sidebar-border mt-auto shrink-0">
          <Button variant="ghost" className="w-full justify-start gap-2 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground">
            <Settings className="w-4 h-4" />
            Settings
          </Button>
        </div>
      </div>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col h-full bg-background relative min-w-0">
        {/* Header */}
        <header className="border-b border-border px-6 py-4 flex items-center justify-between bg-background/80 backdrop-blur-sm sticky top-0 z-10 h-[73px] shrink-0">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" className="md:hidden">
              <Menu className="w-5 h-5" />
            </Button>
          </div>
          <div className="flex items-center gap-3">
            <FileTreeDrawer />
          </div>
        </header>

        {/* Messages Area */}
        <ScrollArea className="flex-1" ref={scrollRef}>
          <div className="max-w-4xl mx-auto flex flex-col pt-8 pb-40 px-4 md:px-8">
            {messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center text-muted-foreground mt-32 text-center animate-in fade-in slide-in-from-bottom-4 duration-1000">
                <div className="w-20 h-20 bg-muted/50 rounded-full flex items-center justify-center mb-6 ring-1 ring-border shadow-sm">
                  <Send className="w-10 h-10 text-primary" />
                </div>
                <h2 className="text-3xl font-semibold text-foreground mb-3 tracking-tight">Welcome to your Agent</h2>
                <p className="max-w-md text-lg">
                  I can write code, run shell commands, and edit files in your secure Modal sandbox.
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {messages.map((message) => (
                  <Message key={message.id} message={message} />
                ))}
              </div>
            )}
          </div>
        </ScrollArea>

        {/* Sticky Input Area */}
        <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-background via-background/95 to-transparent pt-12 pb-6 px-4 md:px-6 z-10 pointer-events-none">
          <div className="max-w-3xl mx-auto pointer-events-auto">
            <form
              onSubmit={handleSubmit}
              className="flex relative items-center bg-card overflow-hidden rounded-2xl border border-border focus-within:ring-2 focus-within:ring-ring focus-within:border-ring transition-all duration-300"
            >
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask the agent to build something..."
                className="flex-1 max-h-64 min-h-[64px] p-4 pl-5 text-foreground placeholder:text-muted-foreground bg-transparent resize-none focus:outline-none text-[15px] leading-relaxed"
                rows={1}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    if (input.trim() && !isGenerating) {
                      handleSubmit(e);
                    }
                  }
                }}
              />
              <div className="pr-4 pl-2 self-end pb-3 shrink-0">
                <Button
                  type="submit"
                  size="icon"
                  disabled={!input.trim() || isGenerating}
                  className={`rounded-xl transition-all duration-300 w-10 h-10 ${input.trim() && !isGenerating
                    ? 'bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm scale-100'
                    : 'bg-muted text-muted-foreground scale-95 opacity-80'
                    }`}
                >
                  {isGenerating ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Send className="w-5 h-5" />
                  )}
                </Button>
              </div>
            </form>
            <div className="text-center mt-3 text-xs text-muted-foreground/70 font-medium">
              Powered by Claude 3.5 Sonnet & Modal Sandboxes
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
