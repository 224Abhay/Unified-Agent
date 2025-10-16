import { Tool, ToolResponse } from '../types';

export class ConversationTool implements Tool {
  name = 'conversation';
  description = 'Handles general conversation and questions that don\'t require web search or document analysis';
  
  private callTextModel: (query: string, context?: string, systemPrompt?: string) => Promise<string>;

  constructor(callTextModel: (query: string, context?: string, systemPrompt?: string) => Promise<string>) {
    this.callTextModel = callTextModel;
  }

  async execute(input: string, context?: any): Promise<ToolResponse> {
    try {
      console.log('ConversationTool: Processing query:', input);
      
      const currentDate = new Date().toLocaleDateString('en-US', { 
        weekday: 'long', 
        year: 'numeric', 
        month: 'long', 
        day: 'numeric' 
      });
      
      const systemPrompt = `You are a helpful AI assistant. Provide thoughtful, accurate, and engaging responses to user queries.
      Be conversational and helpful. If you don't know something specific, say so honestly.
      Current date: ${currentDate}
      
      For queries that might need current information, suggest that the user might want to search for the latest information.
      For queries about specific documents, suggest that the user might want to upload relevant documents.`;

      const response = await this.callTextModel(input, undefined, systemPrompt);

      return {
        tool: 'conversation',
        result: response,
        sources: [],
        data: {
          type: 'general_conversation',
          timestamp: new Date().toISOString()
        }
      };
    } catch (error) {
      console.error('ConversationTool error:', error);
      return {
        tool: 'conversation',
        result: `I encountered an error while processing your request: ${error instanceof Error ? error.message : 'Unknown error'}`,
        sources: []
      };
    }
  }

  // Method to check if tool can handle query (optional, for optimization)
  canHandle(input: string): boolean {
    // Conversation tool can handle any query as a fallback
    return true;
  }
}