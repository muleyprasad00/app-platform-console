import type { GridPageConfiguration } from './app-config.model';

export interface GridConfigChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface GridConfigChatRequest {
  message: string;
  current_config: GridPageConfiguration;
  conversation_history: GridConfigChatTurn[];
}

export interface GridConfigChatResponse {
  message: string;
  updated_config: GridPageConfiguration;
  changes: string[];
}

export interface GridConfigChatDisplayMessage extends GridConfigChatTurn {
  changes?: string[];
}
