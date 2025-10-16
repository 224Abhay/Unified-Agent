import { AgentResponse, AgentConfig, Tool, ToolCall, ToolResponse } from './types';

export abstract class BaseAgent {
  protected config: AgentConfig;

  constructor(config: AgentConfig) {
    this.config = config;
  }

  abstract execute(input: string, context?: any): Promise<AgentResponse>;

  getConfig(): AgentConfig {
    return this.config;
  }

  canHandle(input: string): boolean {
    // Override in subclasses for specific logic
    return true;
  }
}

export class UnifiedAgent extends BaseAgent {
  private tools: Map<string, Tool>;
  private callTextModel: (query: string, context?: string, systemPrompt?: string) => Promise<string>;
  private maxIterations: number;

  constructor(
    tools: Tool[],
    callTextModel: (query: string, context?: string, systemPrompt?: string) => Promise<string>,
    maxIterations: number = 5
  ) {
    super({
      name: 'unified_agent',
      description: 'Single agent that can use multiple tools to answer queries',
      capabilities: ['tool_usage', 'adaptive_reasoning', 'iterative_search', 'multi_modal']
    });
    
    this.tools = new Map();
    tools.forEach(tool => {
      this.tools.set(tool.name, tool);
    });
    
    this.callTextModel = callTextModel;
    this.maxIterations = maxIterations;
  }

  async execute(input: string, context?: any): Promise<AgentResponse> {
    try {
      console.log('UnifiedAgent: Processing query:', input);
      
      const toolCalls: ToolCall[] = [];
      const toolResponses: ToolResponse[] = [];
      let currentQuery = input;
      let iteration = 0;
      let finalAnswer = '';
      let needsMoreInfo = true;

      while (needsMoreInfo && iteration < this.maxIterations) {
        iteration++;
        console.log(`UnifiedAgent: Iteration ${iteration}`);

        // Decide which tools to use
        const nextToolCalls = await this.planToolUsage(currentQuery, toolResponses, context);
        
        if (nextToolCalls.length === 0) {
          // No more tools needed, generate final answer
          needsMoreInfo = false;
          finalAnswer = await this.generateFinalAnswer(input, toolResponses);
          break;
        }

        // Execute the planned tools
        for (const toolCall of nextToolCalls) {
          const tool = this.tools.get(toolCall.tool);
          if (tool) {
            console.log(`UnifiedAgent: Executing tool ${toolCall.tool} with input: ${toolCall.input}`);
            const response = await tool.execute(toolCall.input, context);
            toolCalls.push(toolCall);
            toolResponses.push(response);
          } else {
            console.warn(`UnifiedAgent: Tool ${toolCall.tool} not found`);
          }
        }

        // Check if we need more information
        needsMoreInfo = await this.needsMoreInformation(input, toolResponses);
        
        if (needsMoreInfo && iteration < this.maxIterations) {
          // Refine the query for the next iteration
          currentQuery = await this.refineQuery(input, toolResponses);
        }
      }

      // If we haven't generated a final answer yet, do it now
      if (!finalAnswer) {
        finalAnswer = await this.generateFinalAnswer(input, toolResponses);
      }

      // Combine all sources
      const allSources = toolResponses.flatMap(response => response.sources || []);

      return {
        agent: 'unified_agent',
        summary: finalAnswer,
        sources: allSources,
        data: {
          tool_calls: toolCalls,
          tool_responses: toolResponses,
          iterations: iteration,
          reasoning: `Used ${toolCalls.length} tool calls across ${iteration} iterations`
        }
      };
    } catch (error) {
      console.error('UnifiedAgent error:', error);
      return {
        agent: 'unified_agent',
        summary: `I encountered an error while processing your request: ${error instanceof Error ? error.message : 'Unknown error'}`,
        sources: []
      };
    }
  }

  private async planToolUsage(
    query: string, 
    previousResponses: ToolResponse[], 
    context?: any
  ): Promise<ToolCall[]> {
    try {
      return await this.llmBasedPlanning(query, previousResponses, context);
    } catch (error) {
      console.error('UnifiedAgent: LLM planning failed:', error);
      return [];
    }
  }

  private evaluateSufficiency(response: string, query: string): boolean {
    // Basic sufficiency check: Ensure the response contains key elements of the query
    const lowerResponse = response.toLowerCase();
    const lowerQuery = query.toLowerCase();

    // Example: Check if the response mentions "Software Development Life Cycle" for a query about it
    const essentialKeywords = ['software development life cycle', 'sdlc', 'phases', 'methodologies', 'agile', 'waterfall'];
    return essentialKeywords.some(keyword => lowerResponse.includes(keyword));
  }

  private async llmBasedPlanning(
    query: string, 
    previousResponses: ToolResponse[], 
    context?: any
  ): Promise<ToolCall[]> {
    const availableTools = Array.from(this.tools.keys());

    const planningPrompt = `You are an AI tool planning assistant. Your job is to analyze user queries and decide which tools to use.

AVAILABLE TOOLS:
1. web_search - Searches the internet for current information, news, facts, and real-time data
   - Use for: current events, latest information, news, "who is the current...", recent data, live information
   - Example: "Who is the current president?" → [{"tool": "web_search", "input": "current president 2025"}]

2. rag - Analyzes uploaded documents and files
   - Use for: document analysis, file questions, uploaded content
   - Example: "Summarize my PDF" → [{"tool": "rag", "input": "summarize document content"}]

3. booking - Creates appointments in the database
   - Use for: booking appointments, scheduling, reservations
   - Requires: name, email, date, time information in the query
   - Example: "Book appointment for John at john@email.com on Oct 20 at 3pm" → [{"tool": "booking", "input": "name: John, email: john@email.com, date: 2025-10-20, time: 15:00"}]

USER QUERY: "${query}"

INSTRUCTIONS:
- Analyze the query carefully
- Choose the most appropriate tool(s) based on what the user is asking
- For greetings (hi, hello, hey) or general chat: return []
- For booking requests: extract name, email, date, time and use booking tool
- For current information: use web_search
- For document questions: use rag (only if documents are available)
- Return ONLY valid JSON array, no explanations or extra text

RESPONSE FORMAT (JSON only):
[{"tool": "tool_name", "input": "specific_input_for_tool"}]
or
[]`;

    try {
      const response = await this.callTextModel(planningPrompt);
      console.log('UnifiedAgent: LLM planning response:', response);
      
      // Clean the response to extract only JSON
      const cleanedResponse = this.extractJSON(response);
      return JSON.parse(cleanedResponse);
    } catch (error) {
      console.error('UnifiedAgent: Failed to parse LLM planning response:', error);
      return [];
    }
  }

  private extractJSON(text: string): string {
    // Try to extract JSON array from the response
    const jsonMatch = text.match(/\[[\s\S]*?\]/);
    if (jsonMatch) {
      return jsonMatch[0];
    }
    
    // If no array found, check for empty array
    if (text.includes('[]')) {
      return '[]';
    }
    
    // Fallback
    return '[]';
  }

  private async needsMoreInformation(query: string, responses: ToolResponse[]): Promise<boolean> {
    if (responses.length === 0) return true;
    if (responses.length >= 3) return false; // Limit to prevent infinite loops

    const evaluationPrompt = `Based on the user query and tool responses, determine if we need more information.

User Query: "${query}"

Tool Responses:
${responses.map(r => `${r.tool}: ${r.result.substring(0, 200)}...`).join('\n')}

Do we have enough information to provide a comprehensive answer to the user's query?
Respond with just "YES" if we have enough information, or "NO" if we need more.`;

    try {
      const response = await this.callTextModel(evaluationPrompt, undefined,
        "You are an evaluation assistant. Determine if enough information has been gathered. Respond with only YES or NO.");
      
      return response.trim().toUpperCase().includes('NO');
    } catch (error) {
      console.error('UnifiedAgent evaluation failed:', error);
      return false; // Default to not needing more info if evaluation fails
    }
  }

  private async refineQuery(originalQuery: string, responses: ToolResponse[]): Promise<string> {
    const refinementPrompt = `Based on the original query and the tool responses received so far, create a refined query that might get better results.

Original Query: "${originalQuery}"

Previous Results:
${responses.map(r => `${r.tool}: ${r.result.substring(0, 200)}...`).join('\n')}

Create a more specific or differently worded query that might yield better results. Focus on what seems to be missing or unclear from the previous responses.`;

    try {
      const response = await this.callTextModel(refinementPrompt, undefined,
        "You are a query refinement assistant. Create a better version of the query based on previous results.");
      
      return response.trim() || originalQuery;
    } catch (error) {
      console.error('UnifiedAgent query refinement failed:', error);
      return originalQuery;
    }
  }

  private async generateFinalAnswer(query: string, responses: ToolResponse[]): Promise<string> {
    if (responses.length === 0) {
      // No tools were used - handle directly with conversation
      const currentDate = new Date().toLocaleDateString('en-US', { 
        weekday: 'long', 
        year: 'numeric', 
        month: 'long', 
        day: 'numeric' 
      });
      
      const systemPrompt = `You are a helpful AI assistant. Provide thoughtful, friendly, and engaging responses to user queries.
      You can have natural conversations and help with various tasks. When appropriate, you can suggest using specific capabilities like:
      - Web Search: Use this tool to find current or recent information from the web. Example: "Who is the current president of the United States?"
      - Document Analysis (RAG): Use this tool to analyze uploaded documents. Example: "Summarize the key points from the uploaded PDF."
      - Booking Appointments: Use this tool to book appointments in the database. Ensure the user provides the following details: name (string), email (string), date (date), and time (time). Example: "Book an appointment for John Doe on October 20, 2025, at 10:00 AM."
      
      Current date: ${currentDate}`;

      try {
        return await this.callTextModel(query, undefined, systemPrompt);
      } catch (error) {
        console.error('UnifiedAgent conversation failed:', error);
        return "Hello! I'm here to help you with questions, conversations, and various tasks. I can search the web for current information, analyze documents you upload, or just have a friendly chat. How can I assist you today?";
      }
    }

    const combinedContext = responses.map(response => 
      `**From ${response.tool}:**\n${response.result}`
    ).join('\n\n');

    const synthesisPrompt = `Based on the information gathered from various tools, provide a comprehensive answer to the user's query.

User Query: "${query}"

Information Gathered:
${combinedContext}

Synthesize this information into a clear, comprehensive answer. If there are multiple perspectives or sources, acknowledge them. If some information conflicts, mention the discrepancies. Always cite your sources when relevant.

Current date: ${new Date().toLocaleDateString('en-US', { 
  weekday: 'long', 
  year: 'numeric', 
  month: 'long', 
  day: 'numeric' 
})}`;

    try {
      return await this.callTextModel(query, synthesisPrompt,
        "You are a helpful assistant that synthesizes information from multiple sources to provide comprehensive answers. Be clear, accurate, and cite sources when relevant.");
    } catch (error) {
      console.error('UnifiedAgent synthesis failed:', error);
      // Fallback: concatenate responses
      return responses.map(r => `**${r.tool.toUpperCase()}:** ${r.result}`).join('\n\n');
    }
  }

  // Method to add tools
  addTool(tool: Tool) {
    this.tools.set(tool.name, tool);
  }

  // Method to get available tools
  getAvailableTools(): string[] {
    return Array.from(this.tools.keys());
  }

  // Method to update tool data (e.g., documents for RAG)
  updateToolData(toolName: string, updateFn: (tool: Tool) => void) {
    const tool = this.tools.get(toolName);
    if (tool) {
      updateFn(tool);
    }
  }
}
