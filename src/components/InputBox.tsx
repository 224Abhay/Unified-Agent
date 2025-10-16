import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Send, Globe, Upload, ChevronUp, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface InputBoxProps {
  onSendMessage: (message: string, forceMode?: 'web_search' | 'rag') => void;
  isLoading: boolean;
  hasDocuments: boolean;
  currentMode?: string | null;
  onDocumentUpload: (document: any) => Promise<void>;
  documents: any[];
  onDocumentRemove: (documentId: string) => void;
  isProcessingDocuments: boolean;
}

export const InputBox = ({ 
  onSendMessage, 
  isLoading, 
  hasDocuments, 
  currentMode, 
  onDocumentUpload, 
  documents,
  onDocumentRemove,
  isProcessingDocuments
}: InputBoxProps) => {
  const [message, setMessage] = useState("");
  const [forceWebSearch, setForceWebSearch] = useState(false);
  const [showDocuments, setShowDocuments] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (message.trim() && !isLoading) {
      const forceMode = forceWebSearch ? 'web_search' : undefined;
      onSendMessage(message.trim(), forceMode);
      setMessage("");
      setForceWebSearch(false);
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files && files.length > 0) {
      setIsUploading(true);
      try {
        // Process each file
        for (let i = 0; i < files.length; i++) {
          const file = files[i];
          const fileId = `${file.name}-${Date.now()}-${i}`;
          
          let content = '';
          let processingSuccess = true;
          
          // Handle different file types properly
          if (file.type === 'text/plain' || file.name.endsWith('.txt') || file.name.endsWith('.md')) {
            // Text files - read as text
            try {
              content = await file.text();
              console.log(`Successfully processed text file: ${file.name}`);
            } catch (textError) {
              console.error(`Failed to read text file ${file.name}:`, textError);
              content = `[Text file: ${file.name} - Could not read content]`;
              processingSuccess = false;
            }
          } else if (file.type === 'application/pdf' || file.name.endsWith('.pdf')) {
            // PDF files - need special handling
            try {
              console.log(`Processing PDF file: ${file.name}`);
              // Try to use PDF.js if available
              const arrayBuffer = await file.arrayBuffer();
              console.log(`File converted to ArrayBuffer, size: ${arrayBuffer.byteLength} bytes`);
              
              const pdfjsLib = await import('pdfjs-dist');

              pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.mjs';

              console.log('PDF.js library imported successfully');
              
              const pdfData = new Uint8Array(arrayBuffer);
              console.log('Creating PDF loading task...');
              const loadingTask = pdfjsLib.getDocument({ data: pdfData });
              const pdf = await loadingTask.promise;
              
              console.log(`PDF loaded successfully: ${pdf.numPages} pages`);
              
              // Extract text from all pages
              const textChunks = [];
              for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
                console.log(`Processing page ${pageNum}/${pdf.numPages}`);
                const page = await pdf.getPage(pageNum);
                const textContent = await page.getTextContent();
                const pageText = textContent.items.map((item: any) => item.str).join(' ');
                textChunks.push(pageText);
                console.log(`Page ${pageNum} text length: ${pageText.length} characters`);
              }
              content = textChunks.join('\n\n');
              console.log(`Successfully extracted text from PDF: ${file.name}, total content length: ${content.length} characters`);
              
              // Check if we actually got meaningful content
              if (content.trim().length === 0) {
                console.warn(`PDF ${file.name} extracted but content is empty - may be image-based PDF`);
                content = `[PDF file: ${file.name} - No text content found. This may be an image-based PDF.]`;
                processingSuccess = false;
              }
            } catch (pdfError) {
              console.error(`PDF processing failed for ${file.name}:`, pdfError);
              console.error('Error details:', {
                name: pdfError.name,
                message: pdfError.message,
                stack: pdfError.stack
              });
              // Fallback: create a placeholder document
              content = `[PDF file: ${file.name} - Could not extract text content. Error: ${pdfError.message}]`;
              processingSuccess = false;
            }
          } else if (file.type.includes('word') || file.name.endsWith('.doc') || file.name.endsWith('.docx')) {
            // Word documents - for now, create placeholder
            content = `[Word document: ${file.name} - Text extraction not yet implemented. Please convert to PDF or text format.]`;
            processingSuccess = false;
          } else {
            // Unknown file type - try to read as text
            try {
              content = await file.text();
              console.log(`Successfully processed unknown file type as text: ${file.name}`);
            } catch (textError) {
              console.error(`Failed to read unknown file type ${file.name}:`, textError);
              content = `[File: ${file.name} - Could not read content. This file type may not be supported.]`;
              processingSuccess = false;
            }
          }
          
          // Create a document object similar to what RAGUpload expects
          const document = {
            id: fileId,
            name: file.name,
            size: file.size,
            type: file.type,
            uploadedAt: new Date(),
            content: content,
          };
          
          // Upload the document
          await onDocumentUpload(document);
          
          if (!processingSuccess) {
            console.warn(`File ${file.name} was uploaded but had processing issues`);
          }
        }
      } catch (error) {
        console.error('Failed to upload files:', error);
      } finally {
        setIsUploading(false);
      }
      
      // Reset the input
      event.target.value = '';
    }
  };

  const triggerFileUpload = () => {
    fileInputRef.current?.click();
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className="border-t border-border/50 bg-chat-bg/80 backdrop-blur-sm p-4">
      <div className="max-w-4xl mx-auto">
        {/* Documents Drop-up Section */}
        {documents.length > 0 && (
          <div className={cn(
            "mb-3 transition-all duration-300 ease-in-out overflow-hidden",
            showDocuments ? "max-h-96 opacity-100" : "max-h-0 opacity-0"
          )}>
            <div className="bg-card border border-border rounded-lg p-3 space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-medium">Uploaded Documents ({documents.length})</h4>
                <div className="text-xs text-foreground/60">
                  {documents.filter(d => d.embeddings && d.embeddings.length > 0).length} processed
                </div>
              </div>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {documents.map((doc) => (
                  <div key={doc.id} className="flex items-center justify-between p-2 bg-muted/50 rounded text-sm">
                    <div className="flex-1 min-w-0">
                      <div className="font-medium truncate">{doc.name}</div>
                      <div className="text-xs text-foreground/60">
                        {formatFileSize(doc.size)} • {doc.embeddings && doc.embeddings.length > 0 ? 'Ready' : 'Processing...'}
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onDocumentRemove(doc.id)}
                      className="h-6 w-6 p-0 text-destructive hover:bg-destructive/20 ml-2"
                    >
                      <Trash2 className="w-3 h-3" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="flex items-center gap-2 mb-3 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setForceWebSearch(!forceWebSearch)}
            className={cn(
              "h-7 text-xs transition-all duration-200",
              forceWebSearch && "bg-mode-web-bg text-mode-web border-mode-web/20 hover:bg-mode-web/20"
            )}
            title="Force Web Search"
          >
            <Globe className="w-3 h-3 mr-1" />
            Web Search
          </Button>

          <div className="flex border border-input rounded-md overflow-hidden">
            <Button
              variant="ghost"
              size="sm"
              onClick={triggerFileUpload}
              className={cn(
                "h-7 text-xs transition-all duration-200 rounded-none border-r border-input hover:bg-primary/10"
              )}
              title="Upload Documents"
              disabled={isLoading || isUploading || isProcessingDocuments}
            >
              <Upload className="w-3 h-3 mr-1" />
              {isUploading ? 'Uploading...' : isProcessingDocuments ? 'Processing...' : 'Upload'}
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowDocuments(!showDocuments)}
              className={cn(
                "h-7 text-xs transition-all duration-200 rounded-none hover:bg-primary/10"
              )}
              title="Toggle Documents View"
              disabled={documents.length === 0}
            >
              <ChevronUp 
                className={cn(
                  "w-3 h-3 transition-transform duration-200",
                  showDocuments ? "rotate-180" : ""
                )} 
              />
            </Button>
          </div>

          {/* Hidden file input */}
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.txt,.doc,.docx,.md"
            onChange={handleFileUpload}
            className="hidden"
          />

          {currentMode && (
            <Badge variant="outline" className="ml-auto">
              Current: {currentMode.replace('_', ' ')}
            </Badge>
          )}
        </div>



        <form onSubmit={handleSubmit} className="flex gap-2">
          <Textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Type your message..."
            className="min-h-[44px] max-h-32 resize-none"
            disabled={isLoading}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit(e);
              }
            }}
          />
          <Button
            type="submit"
            disabled={!message.trim() || isLoading}
            className="px-4 h-[44px] bg-gradient-primary hover:bg-gradient-primary/90 text-white"
          >
            <Send className="w-4 h-4" />
          </Button>
        </form>
      </div>
    </div>
  );
};