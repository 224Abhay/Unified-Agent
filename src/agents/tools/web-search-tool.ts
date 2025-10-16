import { Tool, ToolResponse, Source } from '../types';

interface SearchResult {
  title: string;
  url: string;
  snippet: string;
}

export class WebSearchTool implements Tool {
  name = 'web_search';
  description = 'Searches the web for current information and news';
  
  private tavilyApiKey: string;
  private callTextModel: (query: string, context?: string, systemPrompt?: string) => Promise<string>;

  constructor(
    tavilyApiKey: string, 
    callTextModel: (query: string, context?: string, systemPrompt?: string) => Promise<string>
  ) {
    this.tavilyApiKey = tavilyApiKey;
    this.callTextModel = callTextModel;
  }

  async execute(input: string, context?: any): Promise<ToolResponse> {
    if (!this.tavilyApiKey) {
      return {
        tool: 'web_search',
        result: 'Web search is not available: Tavily API key not configured',
        sources: []
      };
    }

    try {
      console.log('WebSearchTool: Searching for:', input);
      
      // Add current date context to the search query for better results
      const currentYear = new Date().getFullYear();
      const enhancedQuery = this.enhanceQueryWithDateContext(input, currentYear);
      
      const searchResults = await this.performWebSearch(enhancedQuery);
      
      if (searchResults.length === 0) {
        return {
          tool: 'web_search',
          result: 'No search results found for your query. Please try rephrasing your question.',
          sources: []
        };
      }

      // Create context from search results
      const searchContext = searchResults.map((result, index) => 
        `[Source ${index + 1}: ${result.title}]\nURL: ${result.url}\nContent: ${result.snippet}`
      ).join('\n\n');

      const systemPrompt = `You are a helpful assistant that provides information based on web search results. 
      Use the search results to provide accurate, up-to-date information. 
      Always cite your sources and include relevant URLs when available.
      Current date: ${new Date().toLocaleDateString('en-US', { 
        weekday: 'long', 
        year: 'numeric', 
        month: 'long', 
        day: 'numeric' 
      })}`;

      const answer = await this.callTextModel(input, searchContext, systemPrompt);

      const sources: Source[] = searchResults.map(result => ({
        title: result.title,
        url: result.url,
        content: result.snippet
      }));

      return {
        tool: 'web_search',
        result: answer,
        sources,
        data: {
          searchQuery: enhancedQuery,
          resultCount: searchResults.length,
          searchTimestamp: new Date().toISOString()
        }
      };
    } catch (error) {
      console.error('WebSearchTool error:', error);
      return {
        tool: 'web_search',
        result: `Error performing web search: ${error instanceof Error ? error.message : 'Unknown error'}`,
        sources: []
      };
    }
  }

  private enhanceQueryWithDateContext(query: string, currentYear: number): string {
    const lowerQuery = query.toLowerCase();
    
    // Add current year context for certain types of queries
    if (lowerQuery.includes('current') || 
        lowerQuery.includes('latest') || 
        lowerQuery.includes('recent') ||
        lowerQuery.includes('who is') ||
        lowerQuery.includes('what is')) {
      return `${query} ${currentYear}`;
    }
    
    return query;
  }

  private async performWebSearch(query: string): Promise<SearchResult[]> {
    try {
      console.log('WebSearchTool: Performing Tavily search for:', query);
      
      const response = await fetch('https://api.tavily.com/search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          api_key: this.tavilyApiKey,
          query: query,
          search_depth: 'basic',
          include_answer: false,
          include_images: false,
          include_raw_content: false,
          max_results: 5,
          include_domains: [],
          exclude_domains: []
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('Tavily API error:', response.status, errorText);
        throw new Error(`Tavily API error: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      console.log('WebSearchTool: Tavily response received:', data.results?.length || 0, 'results');

      if (!data.results || !Array.isArray(data.results)) {
        console.error('Invalid Tavily response format:', data);
        return [];
      }

      return data.results.map((result: any) => ({
        title: result.title || 'No title',
        url: result.url || '',
        snippet: result.content || result.snippet || 'No content available'
      }));
    } catch (error) {
      console.error('Web search failed:', error);
      throw error;
    }
  }

  // Method to check if tool can handle query (optional, for optimization)
  canHandle(input: string): boolean {
    const lowerInput = input.toLowerCase();
    const webSearchKeywords = [
      'current', 'latest', 'recent', 'today', 'now', '2024', '2025',
      'president', 'news', 'weather', 'stock', 'price', 'update',
      'who is', 'what is the current', 'latest news', 'recent events',
      'breaking', 'live', 'happening now', 'current status', 'compare',
      'versus', 'vs', 'difference between'
    ];
    
    return webSearchKeywords.some(keyword => lowerInput.includes(keyword));
  }
}