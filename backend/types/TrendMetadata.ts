// types/TrendMetadata.ts

export type TrendMetadata = {
  image_url: string;
  title?: string;
  style: string;
  tags: string[];
  colors?: string[];
  season?: string;
  occasion?: string;
  style_influences?: string[];
  source: string;
  region?: string;
  purchase_links?: { label: string; url: string }[];
}; 