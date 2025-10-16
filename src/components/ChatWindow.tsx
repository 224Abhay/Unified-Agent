import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Bot, User, Globe, FileText, MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export type MessageMode = 'normal' | 'web_search' | 'rag';

export interface Message {
  id: string;
  content: string;
  role: 'user' | 'assistant';
  mode?: MessageMode;
  timestamp: Date;
  sources?: string[];
  sourceObjects?: Array<{
    title: string;
    url?: string;
    content?: string;
  }>;
  searchResults?: Array<{
    title: string;
    url: string;
    snippet: string;
  }>;
  ragResults?: {
    relevantChunks: string[];
    scores: number[];
  };
}

interface ChatWindowProps {
  messages: Message[];
  isLoading?: boolean;
}

const getModeConfig = (mode: MessageMode) => {
  switch (mode) {
    case 'web_search':
      return {
        icon: Globe,
        label: 'Web Search',
        className: 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-900/20 dark:text-blue-300 dark:border-blue-800'
      };
    case 'rag':
      return {
        icon: FileText,
        label: 'Document RAG',
        className: 'bg-green-100 text-green-700 border-green-200 dark:bg-green-900/20 dark:text-green-300 dark:border-green-800'
      };
    default:
      return {
        icon: MessageCircle,
        label: 'Normal Chat',
        className: 'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-900/20 dark:text-gray-300 dark:border-gray-800'
      };
  }
};

export const ChatWindow = ({ messages, isLoading }: ChatWindowProps) => {
  return (
    <ScrollArea className="flex-1 px-4">
      <div className="max-w-4xl mx-auto py-8 space-y-6">
        {messages.length === 0 ? (
          <div className="text-center py-16">
            <div className="bg-gradient-card rounded-2xl p-8 shadow-chat border border-border/50">
              <div className="bg-gradient-primary bg-clip-text text-transparent text-3xl font-bold mb-4">
                Unified Search & RAG
              </div>
              <p className="text-foreground/70 text-lg mb-6">
                Chat with web search, document analysis, or normal AI assistance
              </p>
              <div className="flex justify-center gap-4 flex-wrap">
                <Badge variant="outline" className="bg-mode-web-bg text-mode-web border-mode-web/20">
                  <Globe className="w-4 h-4 mr-2" />
                  Web Search
                </Badge>
                <Badge variant="outline" className="bg-mode-rag-bg text-mode-rag border-mode-rag/20">
                  <FileText className="w-4 h-4 mr-2" />
                  Document RAG
                </Badge>
                <Badge variant="outline" className="bg-mode-normal-bg text-mode-normal border-mode-normal/20">
                  <MessageCircle className="w-4 h-4 mr-2" />
                  Normal Chat
                </Badge>
              </div>
            </div>
          </div>
        ) : (
          messages.map((message) => {
            const isUser = message.role === 'user';

            // Extract <think>...</think>
            const thinkMatch = !isUser ? message.content.match(/<think>[\s\S]*?<\/think>/i) : null;
            const thinkText = thinkMatch ? thinkMatch[0].replace(/<\/?think>/gi, '').trim() : '';
            const visibleContent = thinkMatch ? message.content.replace(thinkMatch[0], '').trim() : message.content;

            return (
              <div
                key={message.id}
                className={cn(
                  "flex gap-4 animate-fade-in",
                  isUser ? "justify-end" : "justify-start"
                )}
              >
                {!isUser && (
                  <div className="flex-shrink-0 w-10 h-10 rounded-full bg-gradient-primary flex items-center justify-center shadow-glow-primary">
                    <Bot className="w-5 h-5 text-white" />
                  </div>
                )}
                
                <div className={cn(
                  "max-w-[70%] rounded-2xl px-6 py-4 shadow-message transition-all duration-300 hover:shadow-chat",
                  isUser 
                    ? "bg-message-user border border-border/50" 
                    : "bg-message-assistant border border-border/30"
                )}>

                  {!isUser && thinkText && (
                    <details className="mb-3 rounded border border-border/40 bg-muted/20">
                      <summary className="px-3 py-2 text-xs text-foreground/70 cursor-pointer select-none">Thoughts</summary>
                      <div className="px-3 pb-3 text-xs text-foreground/60 whitespace-pre-wrap">
                        {thinkText}
                      </div>
                    </details>
                  )}
                  
                  <div className="text-foreground whitespace-pre-wrap leading-relaxed">
                    {visibleContent.split('**').map((part, index) => 
                      index % 2 === 1 ? (
                        <span key={index} className="font-bold text-lg text-primary">
                          {part}
                        </span>
                      ) : (
                        <span key={index}>{part}</span>
                      )
                    )}
                  </div>
                  
                  {/* Mode Badge - Only show for web_search and rag modes */}
                  {!isUser && message.mode && message.mode !== 'normal' && (
                    <div className="mt-3 flex justify-start">
                      <Badge 
                        variant="outline" 
                        className={cn(
                          "text-xs px-2 py-1",
                          getModeConfig(message.mode).className
                        )}
                      >
                        {(() => {
                          const config = getModeConfig(message.mode);
                          const Icon = config.icon;
                          return (
                            <>
                              <Icon className="w-3 h-3 mr-1" />
                              {config.label}
                            </>
                          );
                        })()}
                      </Badge>
                    </div>
                  )}
                  
                  {message.sources && message.sources.length > 0 && (
                    <div className="mt-4 pt-3 border-t border-border/30">
                      <div className="text-sm text-foreground/60 mb-2">Sources:</div>
                      <div className="space-y-1">
                        {message.sources.map((source, index) => {
                          // Use sourceObjects if available (for web search), otherwise fall back to searchResults
                          const sourceObject = message.sourceObjects?.find(obj => obj.title === source);
                          const isWebSource = sourceObject?.url || (message.searchResults && message.searchResults.some(result => result.title === source));
                          const webResult = sourceObject || (message.searchResults?.find(result => result.title === source));
                          
                          return (
                            <div key={index} className="text-xs">
                              {isWebSource && webResult?.url ? (
                                <a
                                  href={webResult.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-blue-500 hover:text-blue-600 hover:underline transition-colors duration-200 flex items-center gap-1"
                                >
                                  <Globe className="w-3 h-3" />
                                  {source}
                                </a>
                              ) : (
                                <div className="text-foreground/50 flex items-center gap-1">
                                  <FileText className="w-3 h-3" />
                                  {source}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Web Search Results */}
                  {message.searchResults && message.searchResults.length > 0 && (
                    <div className="mt-4 pt-3 border-t border-border/30">
                      <div className="text-sm text-foreground/60 mb-2">Web Search Results:</div>
                      <div className="space-y-2">
                        {message.searchResults.map((result, index) => (
                          <a
                            key={index}
                            href={result.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block text-xs p-2 bg-muted/30 rounded border hover:bg-muted/50 transition-colors duration-200 cursor-pointer"
                          >
                            <div className="font-medium text-foreground/80 hover:text-blue-600 transition-colors duration-200">
                              {result.title}
                            </div>
                            <div className="text-foreground/60 mt-1">{result.snippet}</div>
                            <div className="text-blue-500 mt-1 truncate hover:text-blue-600 transition-colors duration-200">
                              {result.url}
                            </div>
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                  
                  <div className="text-xs text-foreground/40 mt-3">
                    {message.timestamp.toLocaleTimeString()}
                  </div>
                </div>
                
                {isUser && (
                  <div className="flex-shrink-0 w-10 h-10 rounded-full bg-secondary flex items-center justify-center">
                    <User className="w-5 h-5 text-secondary-foreground" />
                  </div>
                )}
              </div>
            );
          })
        )}
        
        {isLoading && (
          <div className="flex gap-4 animate-fade-in">
            <div className="flex-shrink-0 w-10 h-10 rounded-full bg-gradient-primary flex items-center justify-center shadow-glow-primary">
              <Bot className="w-5 h-5 text-white animate-pulse" />
            </div>
            <div className="max-w-[70%] rounded-2xl px-6 py-4 bg-message-assistant border border-border/30">
              <div className="flex items-center gap-2 text-foreground/60">
                <div className="flex gap-1">
                  <div className="w-2 h-2 bg-current rounded-full animate-pulse"></div>
                  <div className="w-2 h-2 bg-current rounded-full animate-pulse" style={{ animationDelay: '0.2s' }}></div>
                  <div className="w-2 h-2 bg-current rounded-full animate-pulse" style={{ animationDelay: '0.4s' }}></div>
                </div>
                <span className="text-sm">Processing...</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </ScrollArea>
  );
};