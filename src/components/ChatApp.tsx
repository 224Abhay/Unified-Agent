import { useState, useEffect, useMemo } from 'react';
import { ChatWindow, Message, MessageMode } from "./ChatWindow";
import { InputBox } from "./InputBox";
import { SettingsModal } from "./SettingsModal";
import { DocumentData } from "./RAGUpload";
import { Button } from "@/components/ui/button";
import {
  Trash2,
  FileText,
  Globe,
  Bot,
  Plus
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { embeddingStorage } from '@/lib/embeddingStorage';
import { ModelConfig, SettingsData } from './SettingsModal';
import { 
  UnifiedAgent,
  RAGTool,
  WebSearchTool,
  ConversationTool,
  AgentResponse 
} from '../agents';

interface Chat {
  id: string;
  title: string;
  messages: Message[];
  documents: ExtendedDocumentData[];
  createdAt: Date;
  updatedAt: Date;
}

interface ExtendedDocumentData extends DocumentData {
  embeddings?: number[][];
  chunks?: string[];
}

interface SearchResult {
  title: string;
  url: string;
  snippet: string;
}

interface RAGResult {
  answer: string;
  sources: string[];
  relevantChunks: string[];
  scores: number[];
}

export const ChatApp = () => {
  const [chats, setChats] = useState<Chat[]>([]);
  const [currentChatId, setCurrentChatId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [currentMode, setCurrentMode] = useState<MessageMode | null>(null);
  const [settings, setSettings] = useState<SettingsData>({
    models: [],
    talivyApiKey: '',
    activeModelId: '',
  });
  const { toast } = useToast();


  // Helper function to get active model info
  const getActiveModelInfo = () => {
    const activeModel = settings.models?.find(model => model.isActive);
    if (!activeModel) {
      throw new Error('No active model configured');
    }
    
    const embeddingModel = activeModel.type === 'ollama' 
      ? activeModel.config.embeddingModel
      : 'gemini-embedding-001';
    
    if (!embeddingModel) {
      throw new Error('Embedding model not configured for active model');
    }
    
    return { 
      type: activeModel.type, 
      embeddingModel,
      model: activeModel
    };
  };

  // Get current chat and its documents
  const currentChat = chats.find(chat => chat.id === currentChatId);
  const currentMessages = currentChat?.messages || [];
  const currentDocuments = currentChat?.documents || [];

  useEffect(() => {
    const savedChats = localStorage.getItem('chatChats');
    const savedSettings = localStorage.getItem('chatSettings');

    if (savedChats) {
      try {
        const parsed = JSON.parse(savedChats);
        const chatsWithDates = parsed.map((chat: any) => ({
          ...chat,
          createdAt: new Date(chat.createdAt),
          updatedAt: new Date(chat.updatedAt),
          documents: (chat.documents || []).map((doc: any) => ({
            ...doc,
            uploadedAt: new Date(doc.uploadedAt),
            // Ensure these properties exist even if they were missing
            chunks: doc.chunks || [],
            embeddings: doc.embeddings || []
          })),
          messages: chat.messages.map((msg: any) => ({
            ...msg,
            timestamp: new Date(msg.timestamp)
          }))
        }));
        setChats(chatsWithDates);

      } catch (error) {
        console.error('Failed to load chats:', error);
      }
    }

    if (savedSettings) {
      try {
        const parsed = JSON.parse(savedSettings);
        
        // Migrate old settings format to new format
        if (parsed.modelProvider && !parsed.models) {
          const migratedSettings: SettingsData = {
            models: [],
            talivyApiKey: parsed.talivyApiKey ?? '',
            activeModelId: '',
          };
          
          // Create a model from old settings
          if (parsed.modelProvider === 'gemini' && parsed.geminiApiKey) {
            const geminiModel: ModelConfig = {
              id: `model-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
              type: 'gemini',
              isActive: true,
              config: {
                apiKey: parsed.geminiApiKey,
              },
            };
            migratedSettings.models.push(geminiModel);
            migratedSettings.activeModelId = geminiModel.id;
          } else if (parsed.modelProvider === 'ollama') {
            const ollamaModel: ModelConfig = {
              id: `model-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
              type: 'ollama',
              isActive: true,
              config: {
                baseUrl: parsed.ollamaBaseUrl,
                chatModel: parsed.ollamaChatModel,
                embeddingModel: parsed.ollamaEmbeddingModel,
              },
            };
            migratedSettings.models.push(ollamaModel);
            migratedSettings.activeModelId = ollamaModel.id;
          }
          
          setSettings(migratedSettings);
        } else {
          const settingsData: SettingsData = {
            models: parsed.models ?? [],
            talivyApiKey: parsed.talivyApiKey ?? '',
            activeModelId: parsed.activeModelId ?? '',
          };
          setSettings(settingsData);
        }
      } catch (error) {
        console.error('Failed to load settings:', error);
      }
    }
  }, []);

  // Handle case when current chat is deleted
  useEffect(() => {
    if (currentChatId && !chats.find(chat => chat.id === currentChatId)) {
      // Current chat was deleted, switch to another one or create new
      if (chats.length > 0) {
        setCurrentChatId(chats[0].id);
      } else {
        setCurrentChatId(null);
      }
    }
  }, [chats, currentChatId]);

  // Save chats to localStorage whenever they change
  useEffect(() => {
    // Only save chats that have messages (don't save empty chats)
    const chatsToSave = chats.filter(chat => chat.messages.length > 0);
    if (chatsToSave.length > 0) {
      try {
        // Sanitize: remove heavy fields (embeddings, chunks) from documents before saving
        const lightweight = chatsToSave.map(chat => ({
          ...chat,
          documents: (chat.documents || []).map(doc => ({
            id: doc.id,
            name: doc.name,
            size: doc.size,
            uploadedAt: doc.uploadedAt,
            // keep content so we can re-chunk/re-embed on load
            content: doc.content,
            // do NOT persist embeddings/chunks
          })),
        }));
        localStorage.setItem('chatChats', JSON.stringify(lightweight));
      } catch (e) {
        console.warn('Failed to persist chats to localStorage, clearing to prevent quota issues:', e);
        try {
          // Fallback: store without documents to avoid quota overflow
          const minimal = chatsToSave.map(chat => ({
            id: chat.id,
            title: chat.title,
            createdAt: chat.createdAt,
            updatedAt: chat.updatedAt,
            messages: chat.messages,
            documents: [],
          }));
          localStorage.setItem('chatChats', JSON.stringify(minimal));
        } catch (e2) {
          // As last resort, clear the key
          localStorage.removeItem('chatChats');
        }
      }
    } else {
      localStorage.removeItem('chatChats');
    }
  }, [chats]);

  // Load stored embeddings when opening/switching to a chat
  useEffect(() => {
    const loadStoredEmbeddings = async () => {
      if (!currentChatId || !currentChat || (currentChat.documents || []).length === 0) return;
      try {
        console.log('Loading stored embeddings for chat...');

        // Try to load stored embeddings for each document
        const updatedDocs: ExtendedDocumentData[] = [];
        for (const doc of currentChat.documents) {
          try {
            // Check if we have valid stored embeddings
            const { type, embeddingModel } = getActiveModelInfo();
            const hasValid = await embeddingStorage.hasValidEmbeddings(
              doc.id,
              currentChatId,
              doc.content,
              type,
              embeddingModel
            );

            if (hasValid) {
              // Load stored embeddings
              const stored = await embeddingStorage.getEmbeddings(
                doc.id,
                currentChatId,
                type,
                embeddingModel
              );

              if (stored && stored.chunks && stored.embeddings) {
                console.log('Using stored embeddings for document:', doc.name);
                updatedDocs.push({
                  ...doc,
                  chunks: stored.chunks,
                  embeddings: stored.embeddings
                });
                continue;
              }
            }
          } catch (error) {
            console.warn('Failed to load stored embeddings for document:', doc.name, error);
          }

          // Fallback: process document if no stored embeddings
          console.log('Processing document for RAG:', doc.name);
          const processed = await processDocumentForRAG({ ...doc, embeddings: [], chunks: [] });
          updatedDocs.push(processed);
        }

        if (updatedDocs.length > 0) {
          setChats(prev => prev.map(chat =>
            chat.id === currentChatId
              ? { ...chat, documents: updatedDocs, updatedAt: new Date() }
              : chat
          ));
        }
      } catch (e) {
        console.warn('Failed to load stored embeddings on chat open:', e);
      }
    };
    loadStoredEmbeddings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentChatId]);

  // Save settings to localStorage whenever they change
  useEffect(() => {
    if (settings) {
      localStorage.setItem('chatSettings', JSON.stringify(settings));
    }
  }, [settings]);

  // Clean up old embeddings periodically (every 24 hours)
  useEffect(() => {
    const cleanupEmbeddings = async () => {
      try {
        await embeddingStorage.clearOldEmbeddings(7 * 24 * 60 * 60 * 1000); // 7 days

        // Log storage stats
        const stats = await embeddingStorage.getStorageStats();
        console.log('Embedding storage stats:', stats);
      } catch (error) {
        console.warn('Failed to cleanup old embeddings:', error);
      }
    };

    // Run cleanup on mount
    cleanupEmbeddings();

    // Set up periodic cleanup (every 24 hours)
    const interval = setInterval(cleanupEmbeddings, 24 * 60 * 60 * 1000);

    return () => clearInterval(interval);
  }, []);

  // Re-embed current chat documents when provider or embedding model changes
  useEffect(() => {
    const reembedIfNeeded = async () => {
      if (!currentChatId || !currentChat || currentDocuments.length === 0) return;
      try {
        console.log('Re-embedding documents due to embedding provider/model change...');

        // Clear old embeddings for this chat since provider/model changed
        await embeddingStorage.clearChatEmbeddings(currentChatId);

        // Re-process each document using current embedding provider
        const updatedDocs = [] as ExtendedDocumentData[];
        for (const doc of currentDocuments) {
          const processed = await processDocumentForRAG(doc);
          updatedDocs.push(processed);
        }

        setChats(prev => prev.map(chat =>
          chat.id === currentChatId
            ? { ...chat, documents: updatedDocs, updatedAt: new Date() }
            : chat
        ));
        console.log('Re-embedding complete');
      } catch (e) {
        console.warn('Re-embedding failed:', e);
      }
    };
    reembedIfNeeded();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.models]);

  // Create a new chat
  const createNewChat = () => {
    setCurrentChatId(null);
  };

  // Delete a chat
  const deleteChat = async (chatId: string) => {
    const chatToDelete = chats.find(chat => chat.id === chatId);
    if (!chatToDelete) return;

    // Clear stored embeddings for this chat
    try {
      await embeddingStorage.clearChatEmbeddings(chatId);
    } catch (error) {
      console.warn('Failed to clear embeddings for deleted chat:', error);
    }

    const remainingChats = chats.filter(chat => chat.id !== chatId);
    setChats(remainingChats);

    // If we deleted the current chat, switch to another one
    if (currentChatId === chatId) {
      if (remainingChats.length > 0) {
        setCurrentChatId(remainingChats[0].id);
      } else {
        setCurrentChatId(null);
      }
    }

    // Remove from localStorage if it was there
    if (chatToDelete.messages.length === 0) {
      localStorage.removeItem('chatChats');
    }

    toast({
      title: "Chat Deleted",
      description: `"${chatToDelete.title}" has been removed.`,
    });
  };

  // Switch to a different chat
  const switchToChat = (chatId: string) => {
    setCurrentChatId(chatId);
  };

  // Update chat title
  const updateChatTitle = (chatId: string, newTitle: string) => {
    if (newTitle.trim()) {
      setChats(prev => prev.map(chat =>
        chat.id === chatId
          ? { ...chat, title: newTitle.trim(), updatedAt: new Date() }
          : chat
      ));
    }

  };

  // Update messages in current chat
  const updateCurrentChatMessages = (newMessages: Message[]) => {
    if (!currentChatId) return;

    setChats(prev => prev.map(chat =>
      chat.id === currentChatId
        ? { ...chat, messages: newMessages, updatedAt: new Date() }
        : chat
    ));
  };

  // Get chat preview (first few words of last message)
  const getChatPreview = (chat: Chat) => {
    if (chat.messages.length === 0) return "No messages yet";
    const lastMessage = chat.messages[chat.messages.length - 1];
    return lastMessage.content.length > 50
      ? lastMessage.content.substring(0, 50) + "..."
      : lastMessage.content;
  };

  // Vector similarity search functions
  const cosineSimilarity = (vecA: number[], vecB: number[]): number => {
    const dot = vecA.reduce((sum, val, i) => sum + val * vecB[i], 0);
    const magA = Math.sqrt(vecA.reduce((sum, val) => sum + val * val, 0));
    const magB = Math.sqrt(vecB.reduce((sum, val) => sum + val * val, 0));
    return dot / (magA * magB);
  };

  const topKDocuments = (queryEmbedding: number[], documentsToSearch: ExtendedDocumentData[], k = 3) => {
    console.log('Searching through', documentsToSearch.length, 'documents');
    console.log('Query embedding dimension:', queryEmbedding.length);

    const validDocs = documentsToSearch.filter(doc => {
      if (!doc.embeddings || doc.embeddings.length === 0) {
        console.log(`Document ${doc.name} has no embeddings, skipping`);
        return false;
      }
      if (!doc.chunks || doc.chunks.length === 0) {
        console.log(`Document ${doc.name} has no chunks, skipping`);
        return false;
      }
      return true;
    });

    console.log('Valid documents for search:', validDocs.length);

    const scoredDocs = validDocs.map(doc => {
      // Find the best matching chunk for this document
      const chunkScores = doc.embeddings!.map((chunkEmbedding, index) => {
        const score = cosineSimilarity(queryEmbedding, chunkEmbedding);
        console.log(`Chunk ${index + 1} of ${doc.name}: score ${score.toFixed(4)}`);
        return { score, chunkIndex: index };
      });

      const bestMatch = chunkScores.reduce((best, current) =>
        current.score > best.score ? current : best
      );

      return {
        ...doc,
        score: bestMatch.score,
        bestChunkIndex: bestMatch.chunkIndex
      };
    });

    const topK = scoredDocs
      .sort((a, b) => b.score - a.score)
      .slice(0, k);

    console.log('Top documents found:', topK.map(d => ({ name: d.name, score: d.score.toFixed(4) })));

    return topK;
  };

  // Provider-aware text generation
  const callTextModel = async (query: string, context?: string, systemPrompt?: string, think?: boolean): Promise<string> => {
    // Determine if this is a simple conversation or needs context

    if (!systemPrompt) {
      systemPrompt = "You are a helpful AI assistant."
    }

    if (context) {
      query = context + "\n" + query
    }

    if (!think)
      think = false


    // Find the active model
    const activeModel = settings.models.find(model => model.isActive);
    if (!activeModel) {
      throw new Error('No active model configured');
    }

    if (activeModel.type === 'ollama') {
      if (!activeModel.config.baseUrl || !activeModel.config.chatModel) {
        throw new Error('Ollama base URL and chat model must be configured');
      }
      
      const url = `${activeModel.config.baseUrl}/api/chat`;

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: activeModel.config.chatModel,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: query }
          ],
          stream: false,
          think: false,
        })
      });
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`Ollama chat error: ${res.status} - ${txt}`);
      }
      const data = await res.json();
      const content = data?.message?.content || data?.response || '';
      return content;
    }

    // Gemini
    if (!activeModel.config.apiKey) {
      throw new Error('Gemini API key not configured');
    }

    const systemInstruction = systemPrompt
      ? { parts: [{ text: systemPrompt }] }
      : undefined;

    // Prepare the contents parts
    const contentsParts = [
      ...(context ? [{ text: `Context:\n${context}` }] : []),
      { text: query }
    ];

    const body: any = {
      ...(systemInstruction && { system_instruction: systemInstruction }),
      contents: [
        { parts: contentsParts }
      ]
    };

    const response = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': activeModel.config.apiKey,
        },
        body: JSON.stringify(body)
      }
    );
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Gemini API error: ${response.status} - ${errorText}`);
    }
    const data = await response.json();
    const text = data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join('\n') || '';
    return text;
  };

  // Provider-aware embeddings
  const getEmbedding = async (text: string): Promise<number[]> => {
    // Find the active model
    const activeModel = settings.models.find(model => model.isActive);
    if (!activeModel) {
      throw new Error('No active model configured');
    }

    if (activeModel.type === 'ollama') {
      if (!activeModel.config.baseUrl || !activeModel.config.embeddingModel) {
        throw new Error('Ollama base URL and embedding model must be configured');
      }
      
      const url = `${activeModel.config.baseUrl}/api/embeddings`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: activeModel.config.embeddingModel,
          prompt: text
        })
      });
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`Ollama embeddings error: ${res.status} - ${txt}`);
      }
      const data = await res.json();
      // Ollama returns { embedding: number[] }
      if (!data.embedding) throw new Error('Invalid Ollama embedding response');
      return data.embedding as number[];
    }

    // Gemini embeddings
    if (!activeModel.config.apiKey) {
      throw new Error('Gemini API key not configured');
    }
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/embedding-001:embedContent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-goog-api-key': activeModel.config.apiKey,
      },
      body: JSON.stringify({
        model: "models/embedding-001",
        content: { parts: [{ text }] }
      })
    });
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Embedding API error: ${response.status} - ${errorText}`);
    }
    const data = await response.json();
    if (!data.embedding || !data.embedding.values) {
      throw new Error('Invalid embedding response format');
    }
    return data.embedding.values;
  };

  // Initialize agents
  const agents = useMemo(() => {
    if (!settings.models || settings.models.length === 0) return null;
    
    const activeModel = settings.models.find(model => model.isActive);
    if (!activeModel) return null;

    // Create tools
    const ragTool = new RAGTool(currentDocuments, getEmbedding, callTextModel);
    const webSearchTool = new WebSearchTool(settings.talivyApiKey, callTextModel);
    const conversationTool = new ConversationTool(callTextModel);
    
    // Create single unified agent with all tools
    const agent = new UnifiedAgent([ragTool, webSearchTool, conversationTool], callTextModel);

    return {
      agent,
      ragTool,
      webSearchTool,
      conversationTool
    };
  }, [settings, currentDocuments]);




  // Process document and generate embeddings
  const processDocumentForRAG = async (document: ExtendedDocumentData): Promise<ExtendedDocumentData> => {
    try {
      console.log('=== PROCESS DOCUMENT START ===');
      console.log('Processing document for RAG:', document.name);
      console.log('Document content length:', document.content.length);

      // Check if embeddings are already stored
      const { type, embeddingModel } = getActiveModelInfo();
      const storedEmbedding = await embeddingStorage.getEmbeddings(
        document.id,
        currentChatId || 'temp',
        type,
        embeddingModel
      );

      if (storedEmbedding && storedEmbedding.chunks && storedEmbedding.embeddings) {
        console.log('Using pre-stored embeddings for document:', document.name);
        return {
          ...document,
          chunks: storedEmbedding.chunks,
          embeddings: storedEmbedding.embeddings
        };
      }

      // Split document into chunks
      const chunks = splitDocumentIntoChunks(document.content);
      console.log('Created', chunks.length, 'chunks');
      console.log('First chunk preview:', chunks[0]?.substring(0, 100));

      if (chunks.length === 0) {
        throw new Error('No chunks created from document');
      }

      // Generate embeddings for each chunk
      console.log('Starting embedding generation...');
      const embeddings = await Promise.all(
        chunks.map(async (chunk, index) => {
          console.log(`Generating embedding for chunk ${index + 1}/${chunks.length}`);
          try {
            const embedding = await getEmbedding(chunk);
            if (!embedding || embedding.length === 0) {
              throw new Error(`Empty embedding for chunk ${index + 1}`);
            }
            console.log(`Chunk ${index + 1} embedding generated, dimension:`, embedding.length);
            return embedding;
          } catch (chunkError) {
            console.error(`Failed to embed chunk ${index + 1}:`, chunkError);
            throw chunkError;
          }
        })
      );

      console.log('Generated embeddings for all chunks');
      console.log('Embedding dimensions:', embeddings.map(e => e.length));

      const processedDoc = {
        ...document,
        chunks,
        embeddings
      };

      // Store embeddings for future use
      await embeddingStorage.storeEmbeddings(
        document.id,
        currentChatId || 'temp',
        document.content,
        chunks,
        embeddings,
        type,
        embeddingModel
      );

      console.log('=== PROCESS DOCUMENT SUCCESS ===');
      console.log('Processed document:', {
        name: processedDoc.name,
        chunksCount: processedDoc.chunks?.length,
        embeddingsCount: processedDoc.embeddings?.length
      });

      return processedDoc;
    } catch (error) {
      console.error('=== PROCESS DOCUMENT FAILED ===');
      console.error('Document processing failed:', error);
      throw error; // Re-throw to handle in calling function
    }
  };

  // Split document into chunks for RAG - increased chunk size for better context
  const splitDocumentIntoChunks = (content: string, chunkSize = 2000): string[] => {
    console.log('=== CHUNKING START ===');
    console.log('Content length:', content.length);
    console.log('Chunk size:', chunkSize);

    // Split by sentences first, then by words if needed
    const sentences = content.split(/[.!?]+/).filter(s => s.trim().length > 0);
    console.log('Sentences found:', sentences.length);

    const chunks = [];
    let currentChunk = '';

    for (const sentence of sentences) {
      const sentenceWithPunctuation = sentence.trim() + '.';

      if (currentChunk.length + sentenceWithPunctuation.length <= chunkSize) {
        currentChunk += (currentChunk ? ' ' : '') + sentenceWithPunctuation;
      } else {
        if (currentChunk) {
          chunks.push(currentChunk.trim());
        }
        currentChunk = sentenceWithPunctuation;
      }
    }

    // Add the last chunk if it exists
    if (currentChunk.trim()) {
      chunks.push(currentChunk.trim());
    }

    console.log('Chunks created by sentence splitting:', chunks.length);

    // If chunks are too large, split by words as fallback
    if (chunks.length === 0 || chunks.some(chunk => chunk.length > chunkSize * 1.5)) {
      console.log('Using word-based fallback chunking');
      const words = content.split(' ');
      const wordChunks = [];

      for (let i = 0; i < words.length; i += chunkSize) {
        wordChunks.push(words.slice(i, i + chunkSize).join(' '));
      }

      console.log('Word-based chunks created:', wordChunks.length);
      return wordChunks;
    }

    console.log('=== CHUNKING COMPLETE ===');
    console.log('Final chunks:', chunks.length);
    return chunks;
  };

  const handleSendMessage = async (content: string, forceMode?: MessageMode) => {
    // Check if agents are available
    if (!agents) {
      toast({
        title: "No Models Configured",
        description: "Please add at least one AI model in settings to start chatting.",
        variant: "destructive",
      });
      return;
    }

    let chatId = currentChatId;
    if (!chatId) {
      const newChat: Chat = {
        id: `chat-${Date.now()}`,
        title: content.length > 30 ? content.substring(0, 30) + '...' : content,
        messages: [],
        documents: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      setChats(prev => [newChat, ...prev]);
      setCurrentChatId(newChat.id);
      chatId = newChat.id;
    }

    const userMessage: Message = {
      id: `user-${Date.now()}`,
      content,
      role: 'user',
      timestamp: new Date(),
    };

    const updatedMessages = [...currentMessages, userMessage];

    setChats(prev => prev.map(chat =>
      chat.id === chatId
        ? { ...chat, messages: updatedMessages, updatedAt: new Date() }
        : chat
    ));

    // Auto-update chat title if it's still the default
    const currentChatForTitle = chats.find(chat => chat.id === chatId);
    if (currentChatForTitle && currentChatForTitle.title.startsWith('New Chat')) {
      // Generate a better title using the orchestrator
      try {
        const systemPrompt = `Generate a concise, descriptive title (max 40 characters) for a chat conversation. The title should capture the main topic or intent. Respond with only the title, no quotes or extra text.`
        const generatedTitle = await callTextModel(content, null, systemPrompt);
        const newTitle = generatedTitle.trim().length > 0 ? generatedTitle.trim() : (content.length > 30 ? content.substring(0, 30) + '...' : content);

        setChats(prev => prev.map(chat =>
          chat.id === chatId
            ? { ...chat, title: newTitle, updatedAt: new Date() }
            : chat
        ));
      } catch (error) {
        console.error('Failed to generate chat title:', error);
        // Fallback to simple title
        const newTitle = content.length > 30 ? content.substring(0, 30) + '...' : content;
        setChats(prev => prev.map(chat =>
          chat.id === chatId
            ? { ...chat, title: newTitle.trim(), updatedAt: new Date() }
            : chat
        ));
      }
    }

    setIsLoading(true);

    try {
      let agentResponse: AgentResponse;
      let mode: MessageMode = 'normal';

      if (forceMode) {
        // Use specific tool based on force mode
        let toolResponse;
        switch (forceMode) {
          case 'web_search':
            toolResponse = await agents.webSearchTool.execute(content, { documents: currentDocuments });
            mode = 'web_search';
            break;
          case 'rag':
            toolResponse = await agents.ragTool.execute(content, { documents: currentDocuments });
            mode = 'rag';
            break;
          default:
            toolResponse = await agents.conversationTool.execute(content, { documents: currentDocuments });
            mode = 'normal';
        }
        
        // Convert tool response to agent response format
        agentResponse = {
          agent: toolResponse.tool,
          summary: toolResponse.result,
          sources: toolResponse.sources || [],
          data: toolResponse.data
        };
      } else {
        // Use unified agent to determine and execute the best approach
        agentResponse = await agents.agent.execute(content, { documents: currentDocuments });
        
        // Determine mode based on orchestrator response
        if (agentResponse.data?.tool_calls) {
          const toolCalls = agentResponse.data.tool_calls;
          if (toolCalls.some((call: any) => call.tool === 'web_search')) {
            mode = 'web_search';
          } else if (toolCalls.some((call: any) => call.tool === 'rag')) {
            mode = 'rag';
          } else {
            mode = 'normal';
          }
        }
      }

      console.log('Agent response received:', agentResponse);
      setCurrentMode(mode);

      // Convert agent response to message format
      const sources = agentResponse.sources?.map(s => s.title) || [];
      const searchResults = agentResponse.data?.searchResults || [];
      const ragResults = agentResponse.data?.relevantChunks ? {
        relevantChunks: agentResponse.data.relevantChunks,
        scores: agentResponse.data.scores || []
      } : undefined;

      const assistantMessage: Message = {
        id: `assistant-${Date.now()}`,
        content: agentResponse.summary,
        role: 'assistant',
        mode,
        timestamp: new Date(),
        sources: sources.length > 0 ? sources : undefined,
        searchResults: searchResults.length > 0 ? searchResults : undefined,
        // Pass full source objects for web search to enable clickable links
        ...(mode === 'web_search' && agentResponse.sources && { 
          sourceObjects: agentResponse.sources 
        }),
        ...(mode === 'rag' && ragResults && { ragResults }),
      };

      // Add assistant message to current chat
      const finalMessages = [...updatedMessages, assistantMessage];
      setChats(prev => prev.map(chat =>
        chat.id === chatId
          ? { ...chat, messages: finalMessages, updatedAt: new Date() }
          : chat
      ));
    } catch (error) {
      console.error('Error processing message:', error);
      toast({
        title: "Error",
        description: "Failed to process your message. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
      setCurrentMode(null);
    }
  };

  const handleDocumentAdd = async (document: DocumentData) => {
    try {
      console.log('=== DOCUMENT ADD START ===');
      console.log('Adding document:', document.name);
      console.log('Document content length:', document.content.length);
      console.log('Current documents count:', currentDocuments.length);

      // Process document for RAG (generate embeddings and chunks)
      const processedDoc = await processDocumentForRAG(document as ExtendedDocumentData);
      console.log('Document processed successfully:', processedDoc.name);
      console.log('Processed doc has chunks:', processedDoc.chunks?.length);
      console.log('Processed doc has embeddings:', processedDoc.embeddings?.length);

      const updatedDocuments = [...currentDocuments, processedDoc];
      
      setChats(prev => prev.map(chat =>
        chat.id === currentChatId
          ? { ...chat, documents: updatedDocuments, updatedAt: new Date() }
          : chat
      ));

      // Update RAG tool with new documents
      if (agents?.ragTool) {
        agents.ragTool.updateDocuments(updatedDocuments);
      }

      console.log('=== DOCUMENT ADD SUCCESS ===');

      toast({
        title: "Document Added",
        description: `${document.name} has been processed and is now available for RAG queries.`,
      });
    } catch (error) {
      console.error('=== DOCUMENT ADD FAILED ===');
      console.error('Failed to process document:', error);
      // Add document without processing if RAG fails
      const updatedDocuments = [...currentDocuments, document as ExtendedDocumentData];
      setChats(prev => prev.map(chat =>
        chat.id === currentChatId
          ? { ...chat, documents: updatedDocuments, updatedAt: new Date() }
          : chat
      ));
      
      // Update RAG tool with new documents
      if (agents?.ragTool) {
        agents.ragTool.updateDocuments(updatedDocuments);
      }
      
      toast({
        title: "Document Added",
        description: `${document.name} has been added but RAG processing failed.`,
        variant: "destructive",
      });
    }
  };

  const handleDocumentRemove = (documentId: string) => {
    const updatedDocuments = currentDocuments.filter(doc => doc.id !== documentId);
    
    setChats(prev => prev.map(chat =>
      chat.id === currentChatId
        ? { ...chat, documents: updatedDocuments, updatedAt: new Date() }
        : chat
    ));
    
    // Update RAG tool with updated documents
    if (agents?.ragTool) {
      agents.ragTool.updateDocuments(updatedDocuments);
    }
    
    toast({
      title: "Document Removed",
      description: "Document has been removed from RAG index.",
    });
  };

  return (
    <div className="h-screen bg-background flex">
      {/* Sidebar */}
      <div className="w-80 bg-chat-sidebar border-r border-border/50 flex flex-col">
        <div className="p-4 border-b border-border/50">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-8 h-8 bg-gradient-primary rounded-lg flex items-center justify-center">
              <Bot className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="font-bold text-lg">Unified Agent</h1>
            </div>
          </div>

        </div>

        <div className="flex-1 overflow-hidden">
          <div className="p-4 space-y-4">
            {/* New Chat Button */}
            <Button
              onClick={createNewChat}
              className="w-full bg-gradient-primary hover:bg-gradient-primary/90 text-white"
            >
              <Plus className="w-4 h-4 mr-2" />
              New Chat
            </Button>
            <h3 className="font-semibold text-sm text-foreground/70 mb-3">Chats</h3>
            {/* Chat List */}
            <div className="space-y-2 max-h-[60vh] overflow-y-auto scrollbar-hide">

              {chats.length === 0 ? (
                <div className="text-center py-8 text-sm text-foreground/50">
                  No chats yet. Create your first chat!
                </div>
              ) : (
                chats.map((chat) => {
                  const isActive = chat.id === currentChatId;


                  return (
                    <div
                      key={chat.id}
                      className={cn(
                        "group relative p-3 rounded-lg border cursor-pointer transition-all duration-200",
                        isActive
                          ? "bg-primary/10 border-primary/30 shadow-sm"
                          : "bg-card/30 border-border/30 hover:bg-card/50 hover:border-border/50"
                      )}
                      onClick={() => switchToChat(chat.id)}
                    >
                      <>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <h4 className="font-medium text-sm truncate">
                              {chat.title}
                            </h4>
                            <p className="text-xs text-foreground/60 mt-1 line-clamp-2">
                              {getChatPreview(chat)}
                            </p>
                            <div className="flex items-center gap-2 mt-2 text-xs text-foreground/40">
                              <span>{chat.messages.length} messages</span>
                              <span>•</span>
                              <span>{chat.updatedAt.toLocaleDateString()}</span>
                            </div>
                          </div>


                        </div>

                        {/* Delete button - only show on hover */}
                        <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-6 w-6 p-0 text-destructive hover:bg-destructive/20"
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteChat(chat.id);
                            }}
                          >
                            <Trash2 className="w-3 h-3" />
                          </Button>
                        </div>
                      </>
                    </div>
                  );
                })
              )}
            </div>


          </div>
        </div>

        <div className="p-4 border-t border-border/50">
          <SettingsModal onSettingsChange={(settings) => setSettings(settings)} />
        </div>
      </div>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col bg-chat-bg">
        <div className="border-b border-border/50 bg-chat-bg/80 backdrop-blur-sm p-4">
          <div className="max-w-4xl mx-auto flex items-center justify-between">
            <div className="flex items-center gap-4">

              {currentChat && (
                <div className="text-sm text-foreground/70 border-l border-border/50 pl-4">
                  <span className="font-medium">{currentChat.title}</span>
                  {currentDocuments.length > 0 && (
                    <span className="text-foreground/50 ml-2">• {currentDocuments.length} document{currentDocuments.length > 1 ? 's' : ''} available for RAG</span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <>
          {!currentChat ? (
            <div className="flex-1 flex items-center justify-center">
              <div className="text-center max-w-md mx-auto p-8">
                <div className="w-16 h-16 bg-gradient-primary rounded-full flex items-center justify-center mx-auto mb-6">
                  <Bot className="w-8 h-8 text-white" />
                </div>
                <h2 className="text-2xl font-bold mb-4">Welcome to Search Agent</h2>
                <p className="text-foreground/70 mb-6">
                  Start typing below to create a new chat, or click "Start New Chat" to begin. I can help you with:
                </p>
                <div className="items-center space-y-2 mb-6 text-sm text-center">
                  <div className="flex items-center justify-center gap-2">
                    <Globe className="w-4 h-4 text-blue-500" />
                    <span><strong>Web Search:</strong> Current information and news</span>
                  </div>
                  <div className="flex items-center justify-center gap-2">
                    <FileText className="w-4 h-4 text-green-500" />
                    <span><strong>RAG:</strong> Document analysis and Q&A</span>
                  </div>
                </div>
                <Button onClick={createNewChat} className="bg-gradient-primary hover:bg-gradient-primary/90">
                  <Plus className="w-4 h-4 mr-2" />
                  Start New Chat
                </Button>
              </div>
            </div>
          ) : (
            <ChatWindow messages={currentMessages} isLoading={isLoading} />
          )}



          <InputBox
            onSendMessage={handleSendMessage}
            isLoading={isLoading}
            hasDocuments={currentDocuments.length > 0}
            currentMode={currentMode}
            onDocumentUpload={handleDocumentAdd}
            documents={currentDocuments}
            onDocumentRemove={handleDocumentRemove}
            isProcessingDocuments={isLoading && currentMode === 'rag'}
          />
        </>
      </div>
    </div>
  );
};