/**
 * Plain JSON-serializable tool declaration types for browser-to-server Live API sessions.
 * Keeps the browser bundle completely free of @google/genai SDK imports.
 */

export type ToolSchemaType =
  | 'STRING'
  | 'NUMBER'
  | 'INTEGER'
  | 'BOOLEAN'
  | 'ARRAY'
  | 'OBJECT';

export interface ToolSchemaProperty {
  type: ToolSchemaType;
  description?: string;
  items?: ToolSchemaProperty;
  properties?: Record<string, ToolSchemaProperty>;
  required?: string[];
}

export interface ToolFunctionDeclaration {
  name: string;
  description?: string;
  parameters?: {
    type: 'OBJECT';
    properties: Record<string, ToolSchemaProperty>;
    required?: string[];
  };
}
