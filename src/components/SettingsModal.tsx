import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Settings, Loader2, Plus, Trash2, Edit, Check } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export interface ModelConfig {
  id: string;
  type: 'gemini' | 'ollama' | 'chatgpt';
  isActive: boolean;
  config: {
    apiKey?: string;
    baseUrl?: string;
    chatModel?: string;
    embeddingModel?: string;
  };
}

export interface SettingsData {
  models: ModelConfig[];
  talivyApiKey: string;
  activeModelId: string;
}

interface OllamaModel {
  name: string;
  size: number;
}

interface SettingsModalProps {
  onSettingsChange: (settings: SettingsData) => void;
}

export const SettingsModal = ({ onSettingsChange }: SettingsModalProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isAddModelOpen, setIsAddModelOpen] = useState(false);
  const [editingModel, setEditingModel] = useState<ModelConfig | null>(null);
  const [settings, setSettings] = useState<SettingsData>({
    models: [],
    talivyApiKey: '',
    activeModelId: '',
  });
  const [ollamaModels, setOllamaModels] = useState<OllamaModel[]>([]);
  const [isLoadingModels, setIsLoadingModels] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    // Load settings from localStorage
    const savedSettings = localStorage.getItem('chatSettings');
    if (savedSettings) {
      try {
        const parsed = JSON.parse(savedSettings);
        setSettings(parsed);
      } catch (error) {
        console.error('Failed to parse saved settings:', error);
      }
    }
  }, []);

  // Fetch Ollama models when editing an Ollama model
  useEffect(() => {
    if (editingModel?.type === 'ollama' && editingModel.config.baseUrl) {
      fetchOllamaModels(editingModel.config.baseUrl);
    }
  }, [editingModel]);

  const fetchOllamaModels = async (baseUrl: string) => {
    if (!baseUrl) return;
    
    setIsLoadingModels(true);
    try {
      const response = await fetch(`${baseUrl}/api/tags`);
      if (response.ok) {
        const data = await response.json();
        setOllamaModels(data.models || []);
      } else {
        console.error('Failed to fetch Ollama models');
        setOllamaModels([]);
        toast({
          title: "Ollama Error",
          description: "Failed to fetch models. Please check if Ollama is running.",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error('Error fetching Ollama models:', error);
      setOllamaModels([]);
      toast({
        title: "Connection Error",
        description: "Could not connect to Ollama. Please check your base URL and ensure Ollama is running.",
        variant: "destructive",
      });
    } finally {
      setIsLoadingModels(false);
    }
  };

  const generateModelId = (): string => {
    return `model-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  };

  const addModel = (model: Omit<ModelConfig, 'id'>) => {
    const newModel: ModelConfig = {
      ...model,
      id: generateModelId(),
      isActive: true, // New models are always active
    };
    
    const updatedSettings = {
      ...settings,
      models: settings.models.map(m => ({ ...m, isActive: false })).concat(newModel), // Deactivate all existing models
      activeModelId: newModel.id,
    };
    
    setSettings(updatedSettings);
    onSettingsChange(updatedSettings);
  };

  const updateModel = (id: string, updates: Partial<ModelConfig>) => {
    const updatedSettings = {
      ...settings,
      models: settings.models.map(model => 
        model.id === id ? { ...model, ...updates } : model
      ),
    };
    setSettings(updatedSettings);
    onSettingsChange(updatedSettings);
  };

  const deleteModel = (id: string) => {
    const updatedSettings = {
      ...settings,
      models: settings.models.filter(model => model.id !== id),
      activeModelId: settings.activeModelId === id ? '' : settings.activeModelId,
    };
    setSettings(updatedSettings);
    onSettingsChange(updatedSettings);
  };

  const setActiveModel = (id: string) => {
    const updatedSettings = {
      ...settings,
      models: settings.models.map(model => ({
        ...model,
        isActive: model.id === id,
      })),
      activeModelId: id,
    };
    setSettings(updatedSettings);
    onSettingsChange(updatedSettings);
  };

  const handleTavilyApiKeyChange = (value: string) => {
    const updatedSettings = {
      ...settings,
      talivyApiKey: value
    };
    setSettings(updatedSettings);
    onSettingsChange(updatedSettings);
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogTrigger asChild>
          <Button variant="outline" size="sm" className="gap-2">
            <Settings className="w-4 h-4" />
            Settings
          </Button>
        </DialogTrigger>
        <DialogContent className="sm:max-w-[600px] bg-card border-border">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Settings className="w-5 h-5" />
              Chat Settings
            </DialogTitle>
          </DialogHeader>
          
          <div className="space-y-6 py-4">
            {/* Models Section */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <Label className="text-base font-medium">AI Models</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsAddModelOpen(true)}
                  className="gap-2"
                >
                  <Plus className="w-4 h-4" />
                  Add Model
                </Button>
              </div>

              {settings.models.length === 0 ? (
                <Card className="border-dashed">
                  <CardContent className="flex flex-col items-center justify-center py-8">
                    <Settings className="w-8 h-8 text-muted-foreground mb-2" />
                    <p className="text-sm text-muted-foreground text-center">
                      No models configured yet. Add your first model to get started.
                    </p>
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-3">
                  {settings.models.map((model) => (
                    <Card key={model.id} className={`${model.isActive ? 'ring-2 ring-primary' : ''}`}>
                      <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className="flex items-center gap-2">
                              <Badge variant={'secondary'}>
                                {model.type === 'gemini' ? 'Gemini' : model.type === 'ollama' ? 'Ollama' : 'ChatGPT'}
                              </Badge>
                              <span className="font-medium text-sm text-muted-foreground">
                                {model.id.slice(-8)}
                              </span>
                              {model.isActive && (
                                <Badge variant="outline" className="text-green-600 border-green-600">
                                  <Check className="w-3 h-3 mr-1" />
                                  Active
                                </Badge>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {!model.isActive && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setActiveModel(model.id)}
                              >
                                Set Active
                              </Button>
                            )}
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setEditingModel(model)}
                            >
                              <Edit className="w-4 h-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => deleteModel(model.id)}
                              className="text-destructive hover:text-destructive"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>

            {/* Tavily API Key Section */}
            <div className="space-y-2">
              <Label htmlFor="talivy-key">Tavily API Key (Web Search)</Label>
              <Input
                id="talivy-key"
                type="password"
                placeholder="Enter your Tavily API key..."
                value={settings.talivyApiKey}
                onChange={(e) => handleTavilyApiKeyChange(e.target.value)}
                className="bg-input border-input-border"
              />
              <p className="text-xs text-foreground/60">
                Used for Web Search mode. Get yours at{' '}
                <a href="https://tavily.com" target="_blank" rel="noopener noreferrer" 
                  className="text-primary hover:underline">
                  Tavily
                </a>
              </p>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add/Edit Model Dialog */}
      <AddModelDialog
        isOpen={isAddModelOpen || !!editingModel}
        onClose={() => {
          setIsAddModelOpen(false);
          setEditingModel(null);
        }}
        onSave={(model) => {
          if (editingModel) {
            updateModel(editingModel.id, model);
          } else {
            addModel(model);
          }
          setIsAddModelOpen(false);
          setEditingModel(null);
        }}
        model={editingModel}
        ollamaModels={ollamaModels}
        isLoadingModels={isLoadingModels}
        onFetchOllamaModels={fetchOllamaModels}
      />
    </>
  );
};

// Add Model Dialog Component
interface AddModelDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (model: Omit<ModelConfig, 'id'>) => void;
  model?: ModelConfig | null;
  ollamaModels: OllamaModel[];
  isLoadingModels: boolean;
  onFetchOllamaModels: (baseUrl: string) => void;
}

const AddModelDialog = ({ 
  isOpen, 
  onClose, 
  onSave, 
  model, 
  ollamaModels, 
  isLoadingModels, 
  onFetchOllamaModels 
}: AddModelDialogProps) => {
  const [modelType, setModelType] = useState<'gemini' | 'ollama' | 'chatgpt'>('gemini');
  const [apiKey, setApiKey] = useState('');
  const [baseUrl, setBaseUrl] = useState('http://localhost:11434');
  const [chatModel, setChatModel] = useState('llama3.1:8b');
  const [embeddingModel, setEmbeddingModel] = useState('nomic-embed-text');
  const [isActive, setIsActive] = useState(true);

  useEffect(() => {
    if (model) {
      setModelType(model.type);
      setApiKey(model.config.apiKey || '');
      setBaseUrl(model.config.baseUrl || 'http://localhost:11434');
      setChatModel(model.config.chatModel || 'llama3.1:8b');
      setEmbeddingModel(model.config.embeddingModel || 'nomic-embed-text');
      setIsActive(model.isActive);
    } else {
      // Reset form for new model
      setModelType('gemini');
      setApiKey('');
      setBaseUrl('http://localhost:11434');
      setChatModel('llama3.1:8b');
      setEmbeddingModel('nomic-embed-text');
      setIsActive(true);
    }
  }, [model, isOpen]);

  const handleSave = () => {
    const modelConfig: Omit<ModelConfig, 'id'> = {
      type: modelType,
      isActive,
      config: modelType === 'gemini' 
        ? { apiKey }
        : modelType === 'ollama'
        ? { baseUrl, chatModel, embeddingModel }
        : {}
    };

    onSave(modelConfig);
  };

  const isFormValid = () => {
    if (modelType === 'gemini' && !apiKey.trim()) return false;
    if (modelType === 'ollama' && !baseUrl.trim()) return false;
    return true;
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[500px] bg-card border-border">
        <DialogHeader>
          <DialogTitle>
            {model ? 'Edit Model' : 'Add New Model'}
          </DialogTitle>
        </DialogHeader>
        
        <div className="space-y-4 py-4">
          {/* Model Type Selection - Only show when adding new model */}
          {!model && (
            <div className="space-y-2">
              <Label>Model Type</Label>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant={modelType === 'gemini' ? 'default' : 'outline'}
                  onClick={() => setModelType('gemini')}
                  className="px-3"
                >
                  Gemini
                </Button>
                <Button
                  type="button"
                  variant={modelType === 'ollama' ? 'default' : 'outline'}
                  onClick={() => setModelType('ollama')}
                  className="px-3"
                >
                  Ollama
                </Button>
                <Button
                  type="button"
                  variant={modelType === 'chatgpt' ? 'default' : 'outline'}
                  onClick={() => setModelType('chatgpt')}
                  className="px-3"
                  disabled
                >
                  ChatGPT (Coming Soon)
                </Button>
              </div>
            </div>
          )}

          {/* Gemini Configuration */}
          {modelType === 'gemini' && (
            <div className="space-y-2">
              <Label htmlFor="gemini-key">Gemini API Key</Label>
              <Input
                id="gemini-key"
                type="password"
                placeholder="Enter your Gemini API key..."
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                className="bg-input border-input-border"
              />
              <p className="text-xs text-foreground/60">
                Get your API key at{' '}
                <a href="https://makersuite.google.com/app/apikey" target="_blank" rel="noopener noreferrer" 
                  className="text-primary hover:underline">
                  Google AI Studio
                </a>
              </p>
            </div>
          )}

          {/* Ollama Configuration */}
          {modelType === 'ollama' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="ollama-url">Ollama Base URL</Label>
                <div className="flex gap-2">
                  <Input
                    id="ollama-url"
                    placeholder="http://localhost:11434"
                    value={baseUrl}
                    onChange={(e) => setBaseUrl(e.target.value)}
                    className="bg-input border-input-border"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onFetchOllamaModels(baseUrl)}
                    disabled={isLoadingModels}
                    className="px-3"
                  >
                    {isLoadingModels ? <Loader2 className="w-4 h-4 animate-spin" /> : "Refresh"}
                  </Button>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="ollama-chat-model">Chat Model</Label>
                <Select value={chatModel} onValueChange={setChatModel}>
                  <SelectTrigger className="bg-input border-input-border">
                    <SelectValue placeholder="Select a chat model..." />
                  </SelectTrigger>
                  <SelectContent className="bg-input">
                    {ollamaModels.length > 0 ? (
                      ollamaModels.map((model) => (
                        <SelectItem key={model.name} value={model.name}>
                          {model.name} ({(model.size / 1024 / 1024 / 1024).toFixed(1)}GB)
                        </SelectItem>
                      ))
                    ) : (
                      <SelectItem value="no-models" disabled>
                        {isLoadingModels ? "Loading models..." : "No models found"}
                      </SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="ollama-embed-model">Embedding Model</Label>
                <Select value={embeddingModel} onValueChange={setEmbeddingModel}>
                  <SelectTrigger className="bg-input border-input-border">
                    <SelectValue placeholder="Select an embedding model..." />
                  </SelectTrigger>
                  <SelectContent className="bg-input">
                    {ollamaModels.length > 0 ? (
                      ollamaModels.map((model) => (
                        <SelectItem key={model.name} value={model.name}>
                          {model.name} ({(model.size / 1024 / 1024 / 1024).toFixed(1)}GB)
                        </SelectItem>
                      ))
                    ) : (
                      <SelectItem value="no-models" disabled>
                        {isLoadingModels ? "Loading models..." : "No models found"}
                      </SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          {/* ChatGPT Coming Soon */}
          {modelType === 'chatgpt' && (
            <div className="text-center py-8">
              <p className="text-muted-foreground">ChatGPT integration coming soon!</p>
            </div>
          )}


        </div>

        <div className="flex justify-end gap-2 pt-4 border-t border-border/50">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button 
            onClick={handleSave} 
            disabled={!isFormValid()}
            className="bg-primary hover:bg-primary-hover"
          >
            {model ? 'Update Model' : 'Add Model'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};