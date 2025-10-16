export interface AgentResponse {
  agent: string;
  summary: string;
  sources?: Source[];
  data?: any;
}

export interface Source {
  title: string;
  url?: string;
  page?: string;
  content?: string;
}

export interface AgentPlan {
  plan: AgentStep[];
}

export interface AgentStep {
  agent: string;
  input: string;
  priority?: number;
}

export interface OrchestratorResponse {
  final_answer: string;
  sources: Source[];
  agent_responses: AgentResponse[];
  reasoning?: string;
}

export interface AgentConfig {
  name: string;
  description: string;
  capabilities: string[];
}

// Tool-related interfaces
export interface ToolCall {
  tool: string;
  input: string;
}

export interface ToolResponse {
  tool: string;
  result: string;
  sources?: Source[];
  data?: any;
}

export interface Tool {
  name: string;
  description: string;
  execute(input: string, context?: any): Promise<ToolResponse>;
}

export interface ToolAgentResponse {
  summary: string;
  tool_calls: ToolCall[];
  tool_responses: ToolResponse[];
  sources: Source[];
  reasoning?: string;
}
