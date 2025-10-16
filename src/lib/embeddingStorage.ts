// IndexedDB service for storing and retrieving document embeddings

interface StoredEmbedding {
  id: string;
  documentId: string;
  chatId: string;
  content: string;
  chunks: string[];
  embeddings: number[][];
  modelProvider: string;
  embeddingModel: string;
  timestamp: number;
  documentHash: string;
}

class EmbeddingStorage {
  private dbName = 'ChatEmbeddingsDB';
  private version = 1;
  private storeName = 'embeddings';
  private db: IDBDatabase | null = null;

  async init(): Promise<void> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.version);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        this.db = request.result;
        resolve();
      };

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(this.storeName)) {
          const store = db.createObjectStore(this.storeName, { keyPath: 'id' });
          store.createIndex('chatId', 'chatId', { unique: false });
          store.createIndex('documentId', 'documentId', { unique: false });
          store.createIndex('modelProvider', 'modelProvider', { unique: false });
          store.createIndex('embeddingModel', 'embeddingModel', { unique: false });
          store.createIndex('documentHash', 'documentHash', { unique: false });
        }
      };
    });
  }

  private generateDocumentHash(content: string): string {
    // Simple hash function for document content
    let hash = 0;
    for (let i = 0; i < content.length; i++) {
      const char = content.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return hash.toString();
  }

  private generateId(documentId: string, chatId: string, modelProvider: string, embeddingModel: string): string {
    return `${documentId}-${chatId}-${modelProvider}-${embeddingModel}`;
  }

  async storeEmbeddings(
    documentId: string,
    chatId: string,
    content: string,
    chunks: string[],
    embeddings: number[][],
    modelProvider: string,
    embeddingModel: string
  ): Promise<void> {
    if (!this.db) await this.init();

    const id = this.generateId(documentId, chatId, modelProvider, embeddingModel);
    const documentHash = this.generateDocumentHash(content);
    
    const storedEmbedding: StoredEmbedding = {
      id,
      documentId,
      chatId,
      content,
      chunks,
      embeddings,
      modelProvider,
      embeddingModel,
      timestamp: Date.now(),
      documentHash
    };

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([this.storeName], 'readwrite');
      const store = transaction.objectStore(this.storeName);
      const request = store.put(storedEmbedding);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async getEmbeddings(
    documentId: string,
    chatId: string,
    modelProvider: string,
    embeddingModel: string
  ): Promise<StoredEmbedding | null> {
    if (!this.db) await this.init();

    const id = this.generateId(documentId, chatId, modelProvider, embeddingModel);

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([this.storeName], 'readonly');
      const store = transaction.objectStore(this.storeName);
      const request = store.get(id);

      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  }

  async getChatEmbeddings(chatId: string): Promise<StoredEmbedding[]> {
    if (!this.db) await this.init();

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([this.storeName], 'readonly');
      const store = transaction.objectStore(this.storeName);
      const index = store.index('chatId');
      const request = index.getAll(chatId);

      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  }

  async hasValidEmbeddings(
    documentId: string,
    chatId: string,
    content: string,
    modelProvider: string,
    embeddingModel: string
  ): Promise<boolean> {
    const stored = await this.getEmbeddings(documentId, chatId, modelProvider, embeddingModel);
    if (!stored) return false;

    // Check if document content has changed
    const currentHash = this.generateDocumentHash(content);
    return stored.documentHash === currentHash;
  }

  async clearChatEmbeddings(chatId: string): Promise<void> {
    if (!this.db) await this.init();

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([this.storeName], 'readwrite');
      const store = transaction.objectStore(this.storeName);
      const index = store.index('chatId');
      const request = index.getAllKeys(chatId);

      request.onsuccess = () => {
        const keys = request.result;
        if (keys.length === 0) {
          resolve();
          return;
        }

        const deletePromises = keys.map(key => {
          return new Promise<void>((resolveDelete, rejectDelete) => {
            const deleteRequest = store.delete(key);
            deleteRequest.onsuccess = () => resolveDelete();
            deleteRequest.onerror = () => rejectDelete(deleteRequest.error);
          });
        });

        Promise.all(deletePromises).then(() => resolve()).catch(reject);
      };

      request.onerror = () => reject(request.error);
    });
  }

  async clearOldEmbeddings(maxAge: number = 7 * 24 * 60 * 60 * 1000): Promise<void> {
    // Clear embeddings older than maxAge (default: 7 days)
    if (!this.db) await this.init();

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([this.storeName], 'readwrite');
      const store = transaction.objectStore(this.storeName);
      const request = store.openCursor();

      const embeddingsToDelete: IDBValidKey[] = [];
      const cutoffTime = Date.now() - maxAge;

      request.onsuccess = (event) => {
        const cursor = (event.target as IDBRequest).result;
        if (cursor) {
          const embedding = cursor.value as StoredEmbedding;
          if (embedding.timestamp < cutoffTime) {
            embeddingsToDelete.push(cursor.key);
          }
          cursor.continue();
        } else {
          // Delete old embeddings
          if (embeddingsToDelete.length === 0) {
            resolve();
            return;
          }

          const deletePromises = embeddingsToDelete.map(key => {
            return new Promise<void>((resolveDelete, rejectDelete) => {
              const deleteRequest = store.delete(key);
              deleteRequest.onsuccess = () => resolveDelete();
              deleteRequest.onerror = () => rejectDelete(deleteRequest.error);
            });
          });

          Promise.all(deletePromises).then(() => resolve()).catch(reject);
        }
      };

      request.onerror = () => reject(request.error);
    });
  }

  async getStorageStats(): Promise<{ totalEmbeddings: number; totalSize: number }> {
    if (!this.db) await this.init();

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([this.storeName], 'readonly');
      const store = transaction.objectStore(this.storeName);
      const request = store.getAll();

      request.onsuccess = () => {
        const embeddings = request.result || [];
        const totalSize = embeddings.reduce((size, emb) => {
          return size + JSON.stringify(emb).length;
        }, 0);

        resolve({
          totalEmbeddings: embeddings.length,
          totalSize
        });
      };

      request.onerror = () => reject(request.error);
    });
  }
}

// Export singleton instance
export const embeddingStorage = new EmbeddingStorage();

// Initialize on module load
embeddingStorage.init().catch(console.error);
