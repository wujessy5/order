export interface Order {
  id: string;
  externalCode: string;
  senderName: string;
  senderPhone: string;
  senderAddress: string;
  receiverName: string;
  receiverPhone: string;
  receiverAddress: string;
  weight: number;
  quantity: number;
  temperature: string;
  remark: string;
  status: OrderStatus;
  createdAt: string;
}

export type OrderStatus = 'pending' | 'submitted' | 'processing' | 'completed';

export interface ColumnMapping {
  externalCode: string;
  senderName: string;
  senderPhone: string;
  senderAddress: string;
  receiverName: string;
  receiverPhone: string;
  receiverAddress: string;
  weight: string;
  quantity: string;
  temperature: string;
  remark: string;
}

export interface ParsedExcelData {
  columns: string[];
  rows: Record<string, string | number>[][];
  columnMapping: ColumnMapping | null;
}

export interface ParseProgress {
  percentage: number;
  current: number;
  total: number;
  message: string;
}

export interface TemplatePattern {
  name: string;
  matchScore: number;
  mappings: Record<string, string[]>;
}

export interface SavedMapping {
  id: string;
  name: string;
  columns: string[];
  mapping: ColumnMapping;
  createdAt: string;
  usageCount: number;
}
