import { Tool, ToolResponse, Source } from '../types';

interface DocumentData {
  id: string;
  name: string;
  content: string;
  chunks?: string[];
  embeddings?: number[][];
}

interface RAGResult {
  answer: string;
  sources: string[];
  relevantChunks: string[];
  scores: number[];
}

export class RAGTool implements Tool {
  name = 'rag';
  description = 'Retrieves and analyzes information from uploaded documents';
  
  private documents: DocumentData[];
  private getEmbedding: (text: string) => Promise<number[]>;
  private callTextModel: (query: string, context?: string, systemPrompt?: string) => Promise<string>;

  constructor(
    documents: DocumentData[],
    getEmbedding: (text: string) => Promise<number[]>,
    callTextModel: (query: string, context?: string, systemPrompt?: string) => Promise<string>
  ) {
    this.documents = documents;
    this.getEmbedding = getEmbedding;
    this.callTextModel = callTextModel;
  }

  async execute(input: string, context?: any): Promise<ToolResponse> {
    if (this.documents.length === 0) {
      return {
        tool: 'rag',
        result: 'No documents available for analysis. Please upload documents to use RAG functionality.',
        sources: []
      };
    }

    try {
      console.log('RAGTool: Processing query:', input);
      
      const result = await this.performRAG(input);
      
      const sources: Source[] = result.sources.map(source => ({
        title: source,
        content: result.relevantChunks[result.sources.indexOf(source)]
      }));

      return {
        tool: 'rag',
        result: result.answer,
        sources,
        data: {
          relevantChunks: result.relevantChunks,
          scores: result.scores,
          documentsUsed: result.sources.length
        }
      };
    } catch (error) {
      console.error('RAGTool error:', error);
      return {
        tool: 'rag',
        result: `Error retrieving information from documents: ${error instanceof Error ? error.message : 'Unknown error'}`,
        sources: []
      };
    }
  }

  private async performRAG(query: string): Promise<RAGResult> {
    try {
      // Generate embedding for the query
      const queryEmbedding = await this.getEmbedding(query);
      
      // Find relevant chunks
      const relevantChunks: { chunk: string, source: string, score: number }[] = [];
      
      for (const doc of this.documents) {
        if (!doc.chunks || !doc.embeddings) {
          // If no chunks/embeddings, use entire document
          const similarity = await this.calculateSimilarity(queryEmbedding, doc.content);
          relevantChunks.push({
            chunk: doc.content.substring(0, 1000), // Limit chunk size
            source: doc.name,
            score: similarity
          });
        } else {
          // Use existing chunks and embeddings
          for (let i = 0; i < doc.chunks.length; i++) {
            if (doc.embeddings[i]) {
              const score = this.cosineSimilarity(queryEmbedding, doc.embeddings[i]);
              relevantChunks.push({
                chunk: doc.chunks[i],
                source: doc.name,
                score
              });
            }
          }
        }
      }

      // Sort by relevance and take top chunks
      relevantChunks.sort((a, b) => b.score - a.score);
      const topChunks = relevantChunks.slice(0, 5);

      if (topChunks.length === 0) {
        return {
          answer: 'No relevant information found in the uploaded documents.',
          sources: [],
          relevantChunks: [],
          scores: []
        };
      }

      // Create context from relevant chunks
      const context = topChunks.map((chunk, index) => 
        `[Document ${index + 1}: ${chunk.source}]\n${chunk.chunk}`
      ).join('\n\n');

      // Generate answer using the language model
      const systemPrompt = `You are a helpful assistant that answers questions based on the provided document context. 
      Use only the information from the documents to answer the question. 
      If the information is not in the documents, say so clearly.
      Cite which documents you're using when relevant.
      Current date: ${new Date().toLocaleDateString()}`;

      const answer = await this.callTextModel(query, context, systemPrompt);

      return {
        answer,
        sources: [...new Set(topChunks.map(chunk => chunk.source))],
        relevantChunks: topChunks.map(chunk => chunk.chunk),
        scores: topChunks.map(chunk => chunk.score)
      };
    } catch (error) {
      console.error('RAG processing error:', error);
      throw error;
    }
  }

  private async calculateSimilarity(queryEmbedding: number[], content: string): Promise<number> {
    try {
      const contentEmbedding = await this.getEmbedding(content.substring(0, 500));
      return this.cosineSimilarity(queryEmbedding, contentEmbedding);
    } catch (error) {
      console.error('Error calculating similarity:', error);
      return 0;
    }
  }

  private cosineSimilarity(a: number[], b: number[]): number {
    if (a.length !== b.length) return 0;
    
    let dotProduct = 0;
    let normA = 0;
    let normB = 0;
    
    for (let i = 0; i < a.length; i++) {
      dotProduct += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }
    
    const denominator = Math.sqrt(normA) * Math.sqrt(normB);
    return denominator === 0 ? 0 : dotProduct / denominator;
  }

  // Method to update documents
  updateDocuments(documents: DocumentData[]) {
    this.documents = documents;
  }

  // Method to check if tool can handle query (optional, for optimization)
  canHandle(input: string): boolean {
    return this.documents.length > 0;
  }
}