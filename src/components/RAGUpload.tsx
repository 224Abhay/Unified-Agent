import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Upload, FileText, X, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

export interface DocumentData {
  id: string;
  name: string;
  content: string;
  embedding?: number[];
  uploadedAt: Date;
  size: number;
}

interface RAGUploadProps {
  documents: DocumentData[];
  onDocumentAdd: (document: DocumentData) => void;
  onDocumentRemove: (documentId: string) => void;
  isProcessing?: boolean;
}

export const RAGUpload = ({ documents, onDocumentAdd, onDocumentRemove, isProcessing }: RAGUploadProps) => {
  const [isDragOver, setIsDragOver] = useState(false);
  const [uploadingFiles, setUploadingFiles] = useState<Set<string>>(new Set());
  const [processingStatus, setProcessingStatus] = useState<Record<string, string>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const handleFileSelect = (files: FileList | null) => {
    if (!files) return;
    
    Array.from(files).forEach(file => {
      if (file.type === 'text/plain' || file.type === 'application/pdf' || file.name.endsWith('.md')) {
        processFile(file);
      } else {
        toast({
          title: "Unsupported file type",
          description: `${file.name} is not supported. Please upload text, markdown, or PDF files.`,
          variant: "destructive",
        });
      }
    });
  };

  const processFile = async (file: File) => {
    const fileId = `${file.name}-${Date.now()}`;
    setUploadingFiles(prev => new Set(prev).add(fileId));

    try {
      let content = '';
      
      if (file.type === 'text/plain' || file.name.endsWith('.md')) {
        content = await file.text();
      } else if (file.type === 'application/pdf') {
        try {
          console.log('Starting PDF processing...');
          setProcessingStatus(prev => ({ ...prev, [fileId]: 'Loading PDF...' }));
          
          // Try simple text extraction first (works for some PDFs)
          try {
            console.log('Trying simple text extraction...');
            setProcessingStatus(prev => ({ ...prev, [fileId]: 'Extracting text...' }));
            
            const textContent = await file.text();
            if (textContent && textContent.trim().length > 0) {
              content = textContent;
              console.log('Simple text extraction successful:', content.length, 'characters');
              setProcessingStatus(prev => ({ ...prev, [fileId]: 'Text extraction successful!' }));
            } else {
              throw new Error('No text content found');
            }
          } catch (simpleError) {
            console.log('Simple extraction failed, trying advanced PDF processing...');
            
            // Advanced PDF processing with pdfjs-dist
            const arrayBuffer = await file.arrayBuffer();
            
            const pdfjsLib = await import('pdfjs-dist');
            pdfjsLib.GlobalWorkerOptions.workerSrc = 'public/pdfjs/pdf.worker.mjs';
            console.log('PDF.js loaded via direct import');
            
            const pdfData = new Uint8Array(arrayBuffer);
            console.log('Loading PDF document...');
            setProcessingStatus(prev => ({ ...prev, [fileId]: 'Loading PDF document...' }));
            
            const loadingTask = pdfjsLib.getDocument({ data: pdfData });
            const pdf = await loadingTask.promise;
            
            console.log(`PDF loaded: ${pdf.numPages} pages`);
            
            // Extract text from all pages
            console.log('Extracting text from pages...');
            setProcessingStatus(prev => ({ ...prev, [fileId]: `Extracting text from ${pdf.numPages} pages...` }));
            const textPromises = [];
            for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
              console.log(`Processing page ${pageNum}/${pdf.numPages}`);
              setProcessingStatus(prev => ({ ...prev, [fileId]: `Processing page ${pageNum}/${pdf.numPages}...` }));
              const page = await pdf.getPage(pageNum);
              const textContent = await page.getTextContent();
              const pageText = textContent.items
                .map((item: any) => item.str)
                .join(' ');
              textPromises.push(pageText);
            }
            
            content = textPromises.join('\n');
            
            if (!content || content.trim().length === 0) {
              throw new Error('PDF appears to be empty or unreadable. This might be an image-based PDF with no text content.');
            }
            
            console.log(`Advanced PDF processing successful: ${content.length} characters extracted`);
            setProcessingStatus(prev => ({ ...prev, [fileId]: 'Advanced processing successful!' }));
          }
          
        } catch (pdfError) {
          console.error('PDF processing failed:', pdfError);
          
          // Provide more helpful error messages
          let errorMessage = 'Failed to process PDF';
          if (pdfError.message.includes('Invalid PDF')) {
            errorMessage = 'Invalid or corrupted PDF file';
          } else if (pdfError.message.includes('Password')) {
            errorMessage = 'PDF is password protected';
          } else if (pdfError.message.includes('empty')) {
            errorMessage = 'PDF appears to be empty or image-based';
          } else if (pdfError.message.includes('Failed to fetch')) {
            errorMessage = 'PDF processing library failed to load. Please try again.';
          } else {
            errorMessage = `PDF processing failed: ${pdfError.message}`;
          }
          
          throw new Error(errorMessage);
        }
      }

      if (!content || content.trim().length === 0) {
        throw new Error('File appears to be empty');
      }

      const document: DocumentData = {
        id: fileId,
        name: file.name,
        content: content.trim(),
        uploadedAt: new Date(),
        size: file.size,
      };

      console.log(`Document created: ${document.name} (${document.content.length} chars)`);
      onDocumentAdd(document);
      
      toast({
        title: "Document uploaded",
        description: `${file.name} has been processed and is ready for RAG queries.`,
      });
    } catch (error) {
      console.error('Error processing file:', error);
      toast({
        title: "Upload failed",
        description: `Failed to process ${file.name}: ${error.message}`,
        variant: "destructive",
      });
    } finally {
      setUploadingFiles(prev => {
        const newSet = new Set(prev);
        newSet.delete(fileId);
        return newSet;
      });
      // Clear processing status after a delay
      setTimeout(() => {
        setProcessingStatus(prev => {
          const newStatus = { ...prev };
          delete newStatus[fileId];
          return newStatus;
        });
      }, 3000); // Show success message for 3 seconds
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    handleFileSelect(e.dataTransfer.files);
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className="space-y-3">
      {/* Document List */}
      {documents.length > 0 ? (
        <div className="space-y-2">
          {documents.map((doc) => (
            <div key={doc.id} className="flex items-center justify-between p-2 bg-muted/30 rounded-lg border border-border/30">
                              <div className="flex items-center gap-2 flex-1 min-w-0">
                  <div className="flex-shrink-0">
                    {uploadingFiles.has(doc.id) ? (
                      <Loader2 className="w-3 h-3 animate-spin text-primary" />
                    ) : (
                      <FileText className="w-3 h-3 text-green-600" />
                    )}
                  </div>
                  
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-xs truncate">{doc.name}</div>
                    <div className="text-xs text-foreground/60">
                      {formatFileSize(doc.size)}
                      {processingStatus[doc.id] && (
                        <span className="ml-2 text-blue-600">
                          • {processingStatus[doc.id]}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onDocumentRemove(doc.id)}
                className="flex-shrink-0 h-6 w-6 p-0 hover:bg-destructive/10 hover:text-destructive"
              >
                <X className="w-3 h-3" />
              </Button>
            </div>
          ))}
        </div>
      ) : null}
      
      {/* Compact Upload Area */}
      <Button
        variant="outline"
        className={cn(
          "w-full h-auto p-3 border-dashed transition-all duration-200",
          isDragOver && "border-primary bg-primary/5",
          isProcessing && "opacity-50 cursor-not-allowed"
        )}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => !isProcessing && fileInputRef.current?.click()}
        disabled={isProcessing}
      >
        <div className="flex items-center gap-2">
          {isProcessing ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Upload className="w-4 h-4" />
          )}
          <span className="text-sm">
            {isProcessing ? "Processing..." : 
             documents.length > 0 ? "Add More Documents" : "Upload Documents for RAG"}
          </span>
        </div>
      </Button>

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".txt,.md,.pdf"
        onChange={(e) => handleFileSelect(e.target.files)}
        className="hidden"
      />
    </div>
  );
};