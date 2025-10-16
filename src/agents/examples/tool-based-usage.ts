/**
 * Example usage of the new Unified Agent System
 * 
 * This demonstrates how to use the new ultra-simplified approach where a single
 * UnifiedAgent can use multiple tools and makes all decisions internally.
 */

import { UnifiedAgent, RAGTool, WebSearchTool, ConversationTool } from '../index';

// Example: How to create and use the new unified agent system
export async function createUnifiedAgent(
  tavilyApiKey: string,
  documents: any[],
  getEmbedding: (text: string) => Promise<number[]>,
  callTextModel: (query: string, context?: string, systemPrompt?: string) => Promise<string>
) {
  // Create tools
  const ragTool = new RAGTool(documents, getEmbedding, callTextModel);
  const webSearchTool = new WebSearchTool(tavilyApiKey, callTextModel);
  const conversationTool = new ConversationTool(callTextModel);
  
  // Create single unified agent with all tools
  const agent = new UnifiedAgent([ragTool, webSearchTool, conversationTool], callTextModel);
  
  return agent;
}

// Example: How the agent decides which tools to use
export async function exampleUsage() {
  const agent = await createUnifiedAgent(
    'your-tavily-api-key',
    [], // documents
    async (text) => [/* embedding */], // getEmbedding function
    async (query, context, systemPrompt) => 'response' // callTextModel function
  );

  // Example 1: Agent will decide to use web search for current information
  const result1 = await agent.execute("Who is the current prime minister of India?");
  console.log('Result 1:', result1);
  // Expected tool calls: [{"tool": "web_search", "input": "current prime minister of India 2025"}]

  // Example 2: Agent might use both web search and RAG if documents are available
  const result2 = await agent.execute("Compare the current prime minister with information in my documents");
  console.log('Result 2:', result2);
  // Expected tool calls: 
  // [
  //   {"tool": "web_search", "input": "current prime minister of India 2025"}, 
  //   {"tool": "rag", "input": "prime minister information comparison"}
  // ]

  // Example 3: Agent can call the same tool multiple times if needed
  const result3 = await agent.execute("Find recent news about technology and also about politics");
  console.log('Result 3:', result3);
  // Expected tool calls:
  // [
  //   {"tool": "web_search", "input": "recent technology news 2025"},
  //   {"tool": "web_search", "input": "recent politics news 2025"}
  // ]

  // Example 4: Simple conversation
  const result4 = await agent.execute("Hello, how are you?");
  console.log('Result 4:', result4);
  // Expected tool calls: [{"tool": "conversation", "input": "Hello, how are you?"}]

  return { result1, result2, result3, result4 };
}

/**
 * Key Benefits of the Ultra-Simplified Approach:
 * 
 * 1. Maximum Simplicity: Just one agent, no orchestrators needed
 * 2. Intelligent Tool Planning: Agent decides which tools to use internally
 * 3. Iterative Execution: Can call tools multiple times if needed
 * 4. Adaptive Intelligence: Refines queries for better results
 * 5. Self-Contained: Everything handled within the single agent
 * 
 * Example Tool Call Structure (handled internally):
 * [
 *   {"tool": "web_search", "input": "who is the prime minister of india"},
 *   {"tool": "rag", "input": "prime minister of india"},
 * ]
 * 
 * The agent processes these internally, evaluates if more information is needed,
 * and can make additional tool calls in subsequent iterations.
 */

// Example: Direct integration with existing ChatApp
export function updateChatAppToUseUnifiedAgent() {
  // Ultra-simple usage:
  /*
  const ragTool = new RAGTool(documents, getEmbedding, callTextModel);
  const webSearchTool = new WebSearchTool(tavilyApiKey, callTextModel);
  const conversationTool = new ConversationTool(callTextModel);
  const agent = new UnifiedAgent([ragTool, webSearchTool, conversationTool], callTextModel);
  
  // Use it directly - agent handles everything internally
  const response = await agent.execute(userQuery, { documents });
  */
}