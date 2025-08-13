// File: scripts/aggregate_trends.ts
// Backend aggregator for clustering fashion trends by similarity

import 'dotenv/config';

import { TrendMetadata } from '../types/TrendMetadata';
import { supabase } from "../lib/supabase";
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import OpenAI from "openai";

const openai = process.env.OPENAI_API_KEY ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY }) : null;

// near top config
const SIM_THRESHOLD = 0.86; // was 0.82

function safeString(v: unknown): string {
  if (v == null) return "";
  try { return typeof v === "string" ? v : String(v); } catch { return ""; }
}

const GENERIC_PATTERNS = [
  /as we look to the future/i,
  /in this (article|post)/i,
  /top \d+ (trends|looks)/i,
  /(fashion|style) (trends|guide)/i,
  /get inspired/i,
  /everything you need to know/i,
  /best.*(202\d|20\d\d)/i,
  /here'?s (how|what)/i,
  /(fashion\s*insider)/i,
  /the\s*cut/i,
  /refinery29/i,
  /fashionista/i,
  /vogue/i,
];

function isGenericTitle(t: string): boolean {
  if (!t) return true;
  const s = t.toLowerCase();
  if (s.length < 8) return true;
  return GENERIC_PATTERNS.some(rx => rx.test(t));
}

function cleanTitle(raw: unknown): string {
  const original = safeString(raw);
  if (!original) return "";
  // collapse whitespace
  let t = original.replace(/\s+/g, " ").trim();
  // take until first hard stop if it's a long blurb
  const cut = t.split(/[.:;–—|•·\-]{1}/)[0].trim();
  t = cut && cut.length >= 8 ? cut : t;
  // strip boilerplate words at ends
  t = t.replace(/^(and|but|so|then)\s+/i, "").replace(/\s+(and|but|so|then)$/i, "").trim();
  // clamp to ~80 chars at word boundary
  if (t.length > 80) {
    const clip = t.slice(0, 80);
    const lastSpace = clip.lastIndexOf(" ");
    t = (lastSpace > 50 ? clip.slice(0, lastSpace) : clip).trim();
  }
  return t;
}

function chooseThemeTitle(
  rawTitles: string[],
  topItemName: string | null,
  style: string | null,
  region: string
): string {
  // prefer best cleaned non-generic source title
  const candidates = rawTitles
    .map(cleanTitle)
    .filter(Boolean)
    .filter(t => !isGenericTitle(t))
    .sort((a, b) => b.length - a.length);
  if (candidates.length) return candidates[0];
  // fallback to item-based
  if (topItemName) {
    const base = `${topItemName}${style ? ` · ${style}` : ""}`;
    return cleanTitle(base);
  }
  // final fallback
  return cleanTitle(style || region || "Trending");
}

type RawLink = { item_name?: string|null; url: string; store_name?: string|null; trend_id: string };

async function copyRawLinksToAggregated(
  supa: SupabaseClient,
  aggregatedId: string,
  rawIds: string[]
) {
  if (!rawIds.length) return;

  const { data: rawLinks, error } = await supa
    .from('fashion_links')
    .select('item_name,url,store_name,trend_id')
    .in('trend_id', rawIds);
  if (error) throw error;
  if (!rawLinks || rawLinks.length === 0) return;

  // de-dupe by URL
  const byUrl = new Map<string, RawLink>();
  for (const rl of rawLinks) {
    if (!rl?.url) continue;
    if (!byUrl.has(rl.url)) byUrl.set(rl.url, rl);
  }

  const toInsert = Array.from(byUrl.values()).map((rl) => ({
    aggregated_id: aggregatedId,
    label: rl.item_name || rl.store_name || 'Shop link',
    url: rl.url,
    source: rl.store_name || 'retail'
  }));

  // idempotent upsert (requires unique index on (aggregated_id,url))
  const { error: upsertErr } = await supa
    .from('aggregated_links')
    .upsert(toInsert, { onConflict: 'aggregated_id,url' });
  if (upsertErr) throw upsertErr;
}

// Analyze fashion items for a cluster to find the top item
async function analyzeClusterFashionItems(cluster: TrendCluster): Promise<{ topItem?: string; items: AggregatedTrendItem[] }> {
  if (cluster.trends.length === 0) return { items: [] };
  
  const rawTrendIds = cluster.trends.map(t => t.id);
  
  // Fetch fashion items for all raw trend IDs in the cluster
  const { data: fashionItems, error } = await supabase
    .from('fashion_items')
    .select('name,category,color,material,attributes,confidence,raw_trend_id')
    .in('raw_trend_id', rawTrendIds);
  
  if (error) {
    console.error(`  ⚠️ Failed to fetch fashion items for cluster:`, error);
    return { items: [] };
  }
  
  if (!fashionItems || fashionItems.length === 0) {
    return { items: [] };
  }
  
  // Group by item name (case-insensitive) and count sources
  const itemGroups = new Map<string, { items: FashionItem[]; rawTrendIds: Set<string> }>();
  
  for (const item of fashionItems) {
    const normalizedName = item.name.toLowerCase();
    if (!itemGroups.has(normalizedName)) {
      itemGroups.set(normalizedName, { items: [], rawTrendIds: new Set() });
    }
    
    const group = itemGroups.get(normalizedName)!;
    group.items.push(item);
    group.rawTrendIds.add(item.raw_trend_id);
  }
  
  // Convert to aggregated items and find top item
  const aggregatedItems: AggregatedTrendItem[] = [];
  let topItem: string | undefined;
  let maxScore = 0;
  
  for (const [normalizedName, group] of itemGroups) {
    const sourcesCount = group.rawTrendIds.size;
    const avgConfidence = group.items.reduce((sum, item) => sum + item.confidence, 0) / group.items.length;
    
    // Score = sources_count + (confidence * 2) - prioritize frequency, then confidence
    const score = sourcesCount + (avgConfidence * 2);
    
    if (score > maxScore) {
      maxScore = score;
      topItem = group.items[0].name; // Use the first occurrence's name (preserves original casing)
    }
    
    const item: AggregatedTrendItem = {
      aggregated_id: '', // Will be set later
      name: group.items[0].name,
      category: group.items[0].category,
    };
    aggregatedItems.push(item);
  }
  
  return { topItem, items: aggregatedItems };
}

// Insert/update aggregated trend items
async function upsertAggregatedTrendItems(aggregatedId: string, items: AggregatedTrendItem[]): Promise<void> {
  if (items.length === 0) return;
  
  // Set the aggregated_id for all items
  const itemsWithId = items.map(item => ({ ...item, aggregated_id: aggregatedId }));
  
  const { error } = await supabase
    .from('aggregated_trend_items')
    .upsert(itemsWithId, { onConflict: 'aggregated_id,name' });
  
  if (error) {
    throw new Error(`Failed to upsert aggregated trend items: ${error.message}`);
  }
}

// Types for the aggregator
type RawTrend = {
  id: string;
  title: string | null;
  style: string | null;
  tags: string[] | null;
  image_url: string | null;
  source: "pinterest" | "instagram" | "blogs";
  region: "IN" | "US" | "UK";
  created_at: string;
};

interface TrendCluster {
  trends: RawTrend[];
  representativeTitle: string;
  unionTags: string[];
  coverImageUrl: string | null;
  region: "IN" | "US" | "UK";
}

interface AggregatedTrend {
  id?: string;
  title: string;
  style: string | null;
  tags: string[];
  image_url: string | null;
  region: "IN" | "US" | "UK";
  items_count: number;
  sources_count: number;
  last_seen: string;
  score: number;
}

interface AggregatedTrendSource {
  aggregated_trend_id: string;
  raw_trend_id: string;
  source: string;
}

interface AggregatedLink {
  aggregated_trend_id: string;
  label: string;
  url: string;
}

// New types for fashion items analysis
interface FashionItem {
  name: string;
  category: string;
  color?: string;
  material?: string;
  attributes?: string[];
  confidence: number;
}

interface AggregatedTrendItem {
  aggregated_id: string;
  name: string;
  category: string;
}

// Parse command line arguments
function parseArgs() {
  const args = process.argv.slice(2);
  const region = args.find(arg => arg.startsWith('--region='))?.split('=')[1] || 'IN';
  
  if (!['IN', 'US', 'UK'].includes(region)) {
    throw new Error('Invalid region. Must be IN, US, or UK');
  }
  
  return { region };
}

async function fetchRecentRawTrends(region: "IN" | "US" | "UK", hours = 48): Promise<RawTrend[]> {
  console.log(`📊 Fetching trends for region ${region}...`);
  
  // First, let's check if the table exists and has any data
  const { data: allData, error: allError } = await supabase
    .from("fashion_trends")
    .select("id,title,style,tags,image_url,source,region,created_at")
    .eq("region", region);
  
  if (allError) {
    console.error("❌ Database error:", allError);
    throw allError;
  }
  
  console.log(`📊 Found ${allData?.length || 0} total trends for region ${region}`);
  
  if (!allData || allData.length === 0) {
    return [];
  }
  
  // Now filter by time
  const sinceIso = new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase
    .from("fashion_trends")
    .select("id,title,style,tags,image_url,source,region,created_at")
    .eq("region", region)
    .gte("created_at", sinceIso)
    .order("created_at", { ascending: false });

  if (error) throw error;
  
  console.log(`📊 Found ${data?.length || 0} recent trends (last ${hours} hours) for region ${region}`);
  return (data ?? []) as RawTrend[];
}

// OpenAI embedding function
async function getEmbeddingOrNull(text: string): Promise<number[] | null> {
  if (!openai) return null;
  const res = await openai.embeddings.create({
    model: "text-embedding-3-small",
    input: text,
  });
  return res.data[0].embedding;
}

// Calculate cosine similarity between two vectors
function cosineSimilarity(vec1: number[], vec2: number[]): number {
  if (vec1.length !== vec2.length) {
    throw new Error('Vectors must have same length');
  }
  
  let dotProduct = 0;
  let norm1 = 0;
  let norm2 = 0;
  
  for (let i = 0; i < vec1.length; i++) {
    dotProduct += vec1[i] * vec2[i];
    norm1 += vec1[i] * vec1[i];
    norm2 += vec2[i] * vec2[i];
  }
  
  norm1 = Math.sqrt(norm1);
  norm2 = Math.sqrt(norm2);
  
  if (norm1 === 0 || norm2 === 0) {
    return 0;
  }
  
  return dotProduct / (norm1 * norm2);
}

// Cluster trends by similarity
async function clusterTrends(trends: RawTrend[], similarityThreshold: number = SIM_THRESHOLD): Promise<TrendCluster[]> {
  console.log(`🔗 Clustering ${trends.length} trends with similarity threshold ${similarityThreshold}...`);
  
  const clusters: TrendCluster[] = [];
  const processed = new Set<string>();
  
  // Build normalized text
  const norm = (t: RawTrend) => [t.title ?? "", t.style ?? "", ...(t.tags ?? [])].join(" ").toLowerCase();
  
  // Try embeddings first; fall back to Jaccard sets
  const useEmbeddings = !!openai;
  
  // Helper for Jaccard similarity
  function jaccardSim(a: Set<string>, b: Set<string>) {
    const inter = new Set([...a].filter(x => b.has(x))).size;
    const union = new Set([...a, ...b]).size;
    return union ? inter / union : 0;
  }
  
  for (const trend of trends) {
    if (processed.has(trend.id)) continue;
    
    const cluster: TrendCluster = {
      trends: [trend],
      representativeTitle: trend.title || trend.style || 'Untitled',
      unionTags: [...(trend.tags || [])],
      coverImageUrl: trend.image_url || '',
      region: trend.region
    };
    
    processed.add(trend.id);
    
    // Find similar trends
    for (const otherTrend of trends) {
      if (processed.has(otherTrend.id)) continue;
      
      let similarity = 0;
      
      if (useEmbeddings) {
        // Try embeddings first
        const embedding1 = await getEmbeddingOrNull(norm(trend));
        const embedding2 = await getEmbeddingOrNull(norm(otherTrend));
        
        if (embedding1 && embedding2) {
          similarity = cosineSimilarity(embedding1, embedding2);
        }
      }
      
      // Fall back to Jaccard if no embeddings
      if (!useEmbeddings || similarity === 0) {
        const words1 = new Set(norm(trend).split(/\s+/).filter(w => w.length > 2));
        const words2 = new Set(norm(otherTrend).split(/\s+/).filter(w => w.length > 2));
        similarity = jaccardSim(words1, words2);
        // Scale Jaccard to be roughly comparable to cosine
        similarity = similarity * 0.5; // Jaccard typically 0-1, cosine -1 to 1
      }
      
      if (similarity >= similarityThreshold) {
        cluster.trends.push(otherTrend);
        processed.add(otherTrend.id);
        
        // Update cluster metadata
        cluster.unionTags = [...new Set([...cluster.unionTags, ...(otherTrend.tags || [])])];
        
        if (otherTrend.title && otherTrend.title.length > cluster.representativeTitle.length) {
          cluster.representativeTitle = otherTrend.title;
        }
        
        if (otherTrend.image_url && otherTrend.image_url.startsWith('https') && otherTrend.image_url.length > (cluster.coverImageUrl?.length || 0)) {
          cluster.coverImageUrl = otherTrend.image_url;
        }
      }
    }
    
    clusters.push(cluster);
  }
  
  console.log(`✅ Created ${clusters.length} clusters`);
  return clusters;
}

// Create aggregated trend
async function createAggregatedTrend(cluster: TrendCluster): Promise<AggregatedTrend> {
  const items_count = cluster.trends.length;
  const sources = new Set(cluster.trends.map(t => t.source));
  const sources_count = sources.size;
  const last_seen = Math.max(...cluster.trends.map(t => new Date(t.created_at).getTime()));
  const score = items_count + (sources_count * 2);
  
  const aggregatedTrend: AggregatedTrend = {
    title: cluster.representativeTitle,
    style: cluster.trends[0].style, // Use first trend's style
    tags: cluster.unionTags,
    image_url: cluster.coverImageUrl || null,
    region: cluster.region,
    items_count,
    sources_count,
    last_seen: new Date(last_seen).toISOString(),
    score
  };
  
  console.log(`📝 Created aggregated trend: ${aggregatedTrend.title} (${items_count} items, ${sources_count} sources, score: ${score})`);
  
  return aggregatedTrend;
}

type Aggregated = {
  id?: string;
  title: string;
  style: string | null;
  tags: string[];
  region: "IN" | "US" | "UK";
  cover_image_url: string | null;
  items_count: number;
  sources_count: number;
  score: number;
};

async function upsertAggregatedTrend(key: string, agg: Aggregated): Promise<string> {
  // key = deterministic string you compute per cluster (e.g., `${region}:${title.toLowerCase()}`)
  // we store it via unique (region,title) or keep a "key" column if you added one.
  const { data, error } = await supabase
    .from("aggregated_trends")
    .upsert(
      {
        title: agg.title,
        style: agg.style,
        tags: agg.tags,
        region: agg.region,
        cover_image_url: agg.cover_image_url,
        items_count: agg.items_count,
        sources_count: agg.sources_count,
        score: agg.score,
        last_seen: new Date().toISOString(),
      },
      { onConflict: "region,title" } // relies on unique(region,title); otherwise switch to insert/select-by-key pattern
    )
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

// Link sources (aggregated_trend_sources)
async function linkSources(aggregated_id: string, raws: RawTrend[]) {
  const rows = raws.map(r => ({
    aggregated_id,
    raw_trend_id: r.id,
    source: r.source,
    raw_title: r.title,
    raw_image_url: r.image_url,
  }));
  if (!rows.length) return;
  const { error } = await supabase.from("aggregated_trend_sources").upsert(rows, {
    onConflict: "aggregated_id,raw_trend_id",
  });
  if (error) throw error;
}



// Main aggregation function
async function aggregateTrends(region: string): Promise<void> {
  console.log(`🚀 Starting trend aggregation for region: ${region}`);
  const startTime = Date.now();
  
  try {
    // 1. Fetch recent trends
    const trends = await fetchRecentRawTrends(region as "IN" | "US" | "UK", 48); // Back to 48 hours for production
    
    if (trends.length === 0) {
      console.log(`⚠️ No recent trends found for region ${region}`);
      return;
    }
    
    // 2. Cluster trends by similarity
    const clusters = await clusterTrends(trends, SIM_THRESHOLD);
    
    if (clusters.length === 0) {
      console.log(`⚠️ No clusters created for region ${region}`);
      return;
    }
    
    // 3. Process each cluster
    let totalAggregated = 0;
    
    for (const cluster of clusters) {
      try {
        console.log(`\n📊 Processing cluster: ${cluster.representativeTitle}`);
        console.log(`   Items: ${cluster.trends.length}, Sources: ${new Set(cluster.trends.map(t => t.source)).size}`);
        
        // Create aggregated trend first
        const aggregatedTrend = await createAggregatedTrend(cluster);
        
        // Compute key for upsert
        const key = `${cluster.region}:${cluster.representativeTitle?.toLowerCase() || "trend"}`;
        
        // Upsert to database
        const aggregatedTrendId = await upsertAggregatedTrend(key, {
          title: cluster.representativeTitle || "Untitled Trend",
          style: aggregatedTrend.style,
          tags: aggregatedTrend.tags,
          region: aggregatedTrend.region as "IN" | "US" | "UK",
          cover_image_url: aggregatedTrend.image_url,
          items_count: aggregatedTrend.items_count,
          sources_count: aggregatedTrend.sources_count,
          score: aggregatedTrend.score
        });
        
        // Link sources
        await linkSources(aggregatedTrendId, cluster.trends);
        
        // Copy raw links to aggregated links
        const rawIdsInCluster = cluster.trends.map(t => t.id);
        await copyRawLinksToAggregated(supabase, aggregatedTrendId, rawIdsInCluster);
        console.log(`↳ links copied for ${aggregatedTrendId} from ${rawIdsInCluster.length} raw items`);
        
        // Analyze and upsert fashion items to get topItem
        const { topItem, items } = await analyzeClusterFashionItems(cluster);
        await upsertAggregatedTrendItems(aggregatedTrendId, items);
        console.log(`↳ fashion items analyzed and upserted for ${aggregatedTrendId}`);
        
        // Build title using new logic
        try {
          const rawTitles = cluster.trends.map(i => safeString(i.title)).filter(Boolean);
          const clusterStyle = cluster.trends[0]?.style || null;
          const finalTitle = chooseThemeTitle(rawTitles, topItem || null, clusterStyle, cluster.region);
          
          // Update the title in the database if we have a better one
          if (finalTitle && finalTitle !== cluster.representativeTitle) {
            await supabase
              .from('aggregated_trends')
              .update({ title: finalTitle })
              .eq('id', aggregatedTrendId);
            console.log(`  🔄 Updated title to: "${finalTitle}"`);
          }
        } catch (titleError) {
          console.warn(`⚠️ Title building failed for cluster ${cluster.representativeTitle}:`, titleError);
          // Continue processing - don't abort the batch
        }
        
        totalAggregated++;
        console.log(`✅ Successfully processed cluster ${totalAggregated}/${clusters.length}`);
        
      } catch (error) {
        console.error(`❌ Failed to process cluster: ${cluster.representativeTitle}`, error);
      }
    }
    
    const executionTime = Date.now() - startTime;
    console.log(`\n🎉 Aggregation complete for region ${region}!`);
    console.log(`📊 Summary:`);
    console.log(`   Total trends processed: ${trends.length}`);
    console.log(`   Clusters created: ${clusters.length}`);
    console.log(`   Successfully aggregated: ${totalAggregated}`);
    console.log(`   Execution time: ${executionTime}ms`);
    
  } catch (error) {
    console.error(`❌ Aggregation failed for region ${region}:`, error);
    throw error;
  }
}

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
  process.exit(1);
});

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
  process.exit(1);
});

// Main execution
async function main() {
  try {
    const { region } = parseArgs();
    
    if (!process.env.OPENAI_API_KEY) {
      console.warn('⚠️ OPENAI_API_KEY not found in .env file. Using mock embeddings.');
    }
    
    await aggregateTrends(region);
    
  } catch (error) {
    console.error('❌ Aggregation script failed:', error);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error('❌ Main execution failed:', error);
  process.exit(1);
});