import 'dotenv/config';
import { supabase } from "../lib/supabase";
import OpenAI from "openai";

// Initialize OpenAI client
const openai = process.env.OPENAI_API_KEY ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY }) : null;

// Types
interface RawTrend {
  id: string;
  title: string | null;
  style: string | null;
  tags: string[] | null;
  image_url: string | null;
  region: "IN" | "US" | "UK";
  source: "pinterest" | "instagram" | "blogs";
}

interface FashionItem {
  name: string;
  category: string;
  color?: string;
  material?: string;
  attributes?: string[];
  confidence: number;
}

interface FashionItemRow {
  raw_trend_id: string;
  name: string;
  category: string;
  color?: string;
  material?: string;
  attributes?: string[];
  confidence: number;
}

// CLI argument parsing
function parseArgs(): { region?: "IN" | "US" | "UK" } {
  const args = process.argv.slice(2);
  const regionArg = args.find(arg => arg.startsWith('--region='));
  
  if (regionArg) {
    const region = regionArg.split('=')[1] as "IN" | "US" | "UK";
    if (['IN', 'US', 'UK'].includes(region)) {
      return { region };
    }
  }
  
  return {}; // Default: all regions
}

// Fetch recent trends that don't have fashion items yet
async function fetchTrendsWithoutItems(region?: "IN" | "US" | "UK"): Promise<RawTrend[]> {
  const sinceIso = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
  
  let query = supabase
    .from("fashion_trends")
    .select("id,title,style,tags,image_url,region,source")
    .gte("created_at", sinceIso);
  
  if (region) {
    query = query.eq("region", region);
  }
  
  const { data, error } = await query;
  
  if (error) {
    throw new Error(`Failed to fetch trends: ${error.message}`);
  }
  
  // Filter out trends that already have fashion items
  const trendsWithItems = await supabase
    .from("fashion_items")
    .select("raw_trend_id")
    .in("raw_trend_id", (data || []).map(t => t.id));
  
  if (trendsWithItems.error) {
    throw new Error(`Failed to check existing items: ${trendsWithItems.error.message}`);
  }
  
  const existingIds = new Set((trendsWithItems.data || []).map(item => item.raw_trend_id));
  const filteredTrends = (data || []).filter(trend => !existingIds.has(trend.id));
  
  return filteredTrends as RawTrend[];
}

// Extract items using OpenAI Vision (for trends with images)
async function extractItemsWithVision(imageUrl: string): Promise<FashionItem[]> {
  if (!openai) {
    throw new Error("OpenAI client not available");
  }
  
  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "Extract up to 5 fashion items from this image. Return a JSON array with fields: name, category, color, material, attributes (array), confidence (0..1). Example: [{\"name\":\"Blue Denim Jacket\",\"category\":\"outerwear\",\"color\":\"blue\",\"material\":\"denim\",\"attributes\":[\"oversized\",\"vintage\"],\"confidence\":0.9}]"
            },
            {
              type: "image_url",
              image_url: {
                url: imageUrl
              }
            }
          ]
        }
      ],
      max_tokens: 1000,
      temperature: 0.1
    });
  
    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error("No response content from OpenAI");
    }
  
    // Extract JSON from response
    const jsonMatch = content.match(/\[.*\]/s);
    if (!jsonMatch) {
      throw new Error("No JSON array found in response");
    }
  
    const items = JSON.parse(jsonMatch[0]) as FashionItem[];
    return items.filter(item => item.name && item.category); // Validate required fields
  } catch (error) {
    console.error("OpenAI Vision extraction failed:", error);
    throw error;
  }
}

// Extract items using text analysis (for trends without images)
async function extractItemsFromText(title: string, tags: string[]): Promise<FashionItem[]> {
  if (!openai) {
    throw new Error("OpenAI client not available");
  }
  
  try {
    const textContent = `${title} ${tags.join(' ')}`.trim();
    
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "user",
          content: `Extract up to 5 fashion items from this text: "${textContent}". Return a JSON array with fields: name, category, color, material, attributes (array), confidence (0..1). Example: [{\"name\":\"Blue Denim Jacket\",\"category\":\"outerwear\",\"color\":\"blue\",\"material\":\"denim\",\"attributes\":[\"oversized\",\"vintage\"],\"confidence\":0.9}]`
        }
      ],
      max_tokens: 1000,
      temperature: 0.1
    });
  
    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error("No response content from OpenAI");
    }
  
    // Extract JSON from response
    const jsonMatch = content.match(/\[.*\]/s);
    if (!jsonMatch) {
      throw new Error("No JSON array found in response");
    }
  
    const items = JSON.parse(jsonMatch[0]) as FashionItem[];
    return items.filter(item => item.name && item.category); // Validate required fields
  } catch (error) {
    console.error("OpenAI text extraction failed:", error);
    throw error;
  }
}

// Fallback keyword-based extraction
function extractItemsWithKeywords(title: string, tags: string[]): FashionItem[] {
  const text = `${title} ${tags.join(' ')}`.toLowerCase();
  
  // Simple keyword mapping
  const itemKeywords = {
    'blazer': 'outerwear',
    'coat': 'outerwear', 
    'jacket': 'outerwear',
    'jeans': 'bottoms',
    'dress': 'dresses',
    'trousers': 'bottoms',
    'pants': 'bottoms',
    'shorts': 'bottoms',
    'skirt': 'bottoms',
    'sunglasses': 'accessories',
    'sneakers': 'footwear',
    'heels': 'footwear',
    'boots': 'footwear',
    'tote': 'accessories',
    'bag': 'accessories',
    'shirt': 'tops',
    'blouse': 'tops',
    'sweater': 'tops',
    'hoodie': 'tops',
    'cardigan': 'tops'
  };
  
  const materialKeywords = {
    'leather': 'leather',
    'denim': 'denim',
    'linen': 'linen',
    'cotton': 'cotton',
    'silk': 'silk',
    'wool': 'wool',
    'knit': 'knitted',
    'suede': 'suede',
    'velvet': 'velvet'
  };
  
  const colorKeywords = {
    'black': 'black',
    'white': 'white', 
    'red': 'red',
    'blue': 'blue',
    'green': 'green',
    'yellow': 'yellow',
    'pink': 'pink',
    'purple': 'purple',
    'orange': 'orange',
    'brown': 'brown',
    'gray': 'gray',
    'grey': 'grey'
  };
  
  const items: FashionItem[] = [];
  
  // Find items by keywords
  for (const [keyword, category] of Object.entries(itemKeywords)) {
    if (text.includes(keyword)) {
      const color = Object.keys(colorKeywords).find(c => text.includes(c)) || undefined;
      const material = Object.keys(materialKeywords).find(m => text.includes(m)) || undefined;
      
      items.push({
        name: keyword.charAt(0).toUpperCase() + keyword.slice(1),
        category,
        color,
        material,
        attributes: [],
        confidence: 0.7
      });
      
      if (items.length >= 5) break;
    }
  }
  
  return items;
}

// Insert fashion items into database
async function insertFashionItems(items: FashionItem[], trend: RawTrend): Promise<void> {
  if (items.length === 0) return;
  
  const rows: FashionItemRow[] = items.map(item => ({
    raw_trend_id: trend.id,
    name: item.name,
    category: item.category,
    color: item.color,
    material: item.material,
    attributes: item.attributes || [],
    confidence: item.confidence
  }));
  
  const { error } = await supabase
    .from("fashion_items")
    .insert(rows);
  
  if (error) {
    throw new Error(`Failed to insert fashion items: ${error.message}`);
  }
}

// Main extraction function
async function extractItems(region?: "IN" | "US" | "UK"): Promise<void> {
  const startTime = Date.now();
  console.log(`🚀 Starting fashion item extraction${region ? ` for region: ${region}` : ' for all regions'}`);
  
  try {
    // Fetch trends without items
    const trends = await fetchTrendsWithoutItems(region);
    console.log(`📊 Found ${trends.length} trends without fashion items`);
    
    if (trends.length === 0) {
      console.log("✅ No trends to process");
      return;
    }
    
    let successCount = 0;
    let errorCount = 0;
    
    // Process each trend
    for (const trend of trends) {
      try {
        console.log(`\n🔍 Processing trend: ${trend.title || 'Untitled'} (${trend.region})`);
        
        let items: FashionItem[] = [];
        
        if (trend.image_url && openai) {
          // Use OpenAI Vision for trends with images
          console.log(`  📸 Using OpenAI Vision for image: ${trend.image_url}`);
          items = await extractItemsWithVision(trend.image_url);
        } else if (openai && trend.title) {
          // Use OpenAI text analysis for trends without images
          console.log(`  📝 Using OpenAI text analysis`);
          items = await extractItemsFromText(trend.title, trend.tags || []);
        } else {
          // Fallback to keyword extraction
          console.log(`  🔑 Using keyword fallback extraction`);
          items = extractItemsWithKeywords(trend.title || '', trend.tags || []);
        }
        
        if (items.length > 0) {
          await insertFashionItems(items, trend);
          console.log(`  ✅ Extracted ${items.length} items`);
          successCount++;
        } else {
          console.log(`  ⚠️ No items extracted`);
        }
        
      } catch (error) {
        console.error(`  ❌ Failed to process trend ${trend.id}:`, error);
        errorCount++;
      }
    }
    
    const executionTime = Date.now() - startTime;
    console.log(`\n🎉 Item extraction complete!`);
    console.log(`📊 Summary:`);
    console.log(`   Total trends processed: ${trends.length}`);
    console.log(`   Successful extractions: ${successCount}`);
    console.log(`   Failed extractions: ${errorCount}`);
    console.log(`   Execution time: ${executionTime}ms`);
    
  } catch (error) {
    console.error(`❌ Item extraction failed:`, error);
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
      console.warn('⚠️ OPENAI_API_KEY not found in .env file. Will use keyword fallback extraction.');
    }
    
    await extractItems(region);
    
  } catch (error) {
    console.error('❌ Item extraction script failed:', error);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error('❌ Main execution failed:', error);
  process.exit(1);
}); 