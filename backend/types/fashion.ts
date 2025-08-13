// File: types/fashion.ts
// Type definitions for fashion trend data

import { TrendMetadata } from './TrendMetadata';

export interface PurchaseLink {
  label: string;
  url: string;
  marketplace?: string;
  price?: string;
  availability?: 'in_stock' | 'out_of_stock' | 'limited';
}

export interface ScraperResult {
  trends: TrendMetadata[];
  total_scraped: number;
  success_count: number;
  error_count: number;
  execution_time: number;
  errors?: string[];
}

export interface ScraperConfig {
  max_items?: number;
  delay_between_requests?: number;
  timeout?: number;
  retry_attempts?: number;
  region?: string;
  keywords?: string[];
}

export interface IngestResult {
  success: boolean;
  record_id?: string;
  error?: string;
  execution_time: number;
} 