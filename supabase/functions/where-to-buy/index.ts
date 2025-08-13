// File: supabase/functions/where-to-buy/index.ts
// Supabase Edge Function for finding purchase links for aggregated trends

import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// Check required environment variables at startup
const PROJECT_URL = Deno.env.get('PROJECT_URL');
const SERVICE_ROLE_KEY = Deno.env.get('SERVICE_ROLE_KEY');

if (!PROJECT_URL || !SERVICE_ROLE_KEY) {
  console.error('Missing PROJECT_URL or SERVICE_ROLE_KEY. Set via `supabase secrets set`.');
  // Note: This will only run during function initialization, not per request
}

// Types for the function
interface WhereToBuyRequest {
  aggregated_id: string;
  region: 'IN' | 'US' | 'UK';
  budget?: number;
}

interface PurchaseLink {
  label: string;
  url: string;
  source: string;
}

interface AggregatedTrend {
  id: string;
  title: string;
  style: string;
  tags: string[];
  region: string;
}

interface AggregatedLink {
  id?: string;
  aggregated_id: string;
  label: string;
  url: string;
  source: string;
}

interface WhereToBuyResponse {
  success: boolean;
  links: PurchaseLink[];
  status: string;
  cached: boolean;
  inserted?: number;
  error?: string;
}

// Mock function to find purchase links based on trend data
// TODO: Integrate with real Comet agent for intelligent product discovery
async function findPurchaseLinks(
  trend: AggregatedTrend, 
  region: string, 
  budget?: number
): Promise<PurchaseLink[]> {
  console.log(`🔍 Finding purchase links for trend: ${trend.title} (${region})`);
  
  const mockLinks: PurchaseLink[] = [];
  
  // Encode the title for URL safety
  const q = encodeURIComponent(trend.title);
  
  // Region-specific retailer mapping
  const retailers = {
    'IN': {
      'fashion': ['Myntra', 'Ajio', 'Nykaa Fashion', 'Flipkart Fashion'],
      'sustainable': ['Doodlage', 'B Label', 'No Nasties', 'Upcycle'],
      'streetwear': ['HRX', 'Roadster', 'Puma', 'Adidas'],
      'luxury': ['Tata Cliq Luxury', 'Reliance Brands', 'Luxury Lane']
    },
    'US': {
      'fashion': ['Nordstrom', 'Macy\'s', 'Bloomingdale\'s', 'Saks Fifth Avenue'],
      'sustainable': ['Reformation', 'Everlane', 'Patagonia', 'Stella McCartney'],
      'streetwear': ['Urban Outfitters', 'Zara', 'H&M', 'Nike'],
      'luxury': ['Net-a-Porter', 'Farfetch', 'Bergdorf Goodman', 'Barneys']
    },
    'UK': {
      'fashion': ['ASOS', 'Topshop', 'River Island', 'New Look'],
      'sustainable': ['People Tree', 'Thought', 'Finisterre', 'Mud Jeans'],
      'streetwear': ['JD Sports', 'Footasylum', 'Size?', 'Office'],
      'luxury': ['Selfridges', 'Harrods', 'Liberty London', 'Matches Fashion']
    }
  };
  
  // Determine style category from trend data
  let styleCategory = 'fashion'; // default
  const styleLower = trend.style.toLowerCase();
  const tagsLower = trend.tags.map(tag => tag.toLowerCase());
  
  if (styleLower.includes('sustainable') || styleLower.includes('eco') || tagsLower.some(tag => tag.includes('sustainable') || tag.includes('eco'))) {
    styleCategory = 'sustainable';
  } else if (styleLower.includes('street') || styleLower.includes('urban') || tagsLower.some(tag => tag.includes('street') || tag.includes('urban'))) {
    styleCategory = 'streetwear';
  } else if (styleLower.includes('luxury') || styleLower.includes('premium') || tagsLower.some(tag => tag.includes('luxury') || tag.includes('premium'))) {
    styleCategory = 'luxury';
  }
  
  // Generate mock links based on style and region
  const regionRetailers = retailers[region as keyof typeof retailers] || retailers['US'];
  const styleRetailers = regionRetailers[styleCategory as keyof typeof regionRetailers] || regionRetailers['fashion'];
  
  // Create 3-5 mock links
  const numLinks = Math.min(3 + Math.floor(Math.random() * 3), styleRetailers.length);
  const selectedRetailers = styleRetailers.slice(0, numLinks);
  
  for (let i = 0; i < selectedRetailers.length; i++) {
    const retailer = selectedRetailers[i];
    const baseUrl = getRetailerBaseUrl(retailer, region);
    
    mockLinks.push({
      label: `Shop at ${retailer}`,
      url: `${baseUrl}/search?q=${q}`,
      source: retailer
    });
  }
  
  // Add some generic fashion marketplace links
  if (region === 'IN') {
    mockLinks.push({
      label: 'Amazon Fashion India',
      url: `https://www.amazon.in/s?k=${q}&rh=n%3A1571271031`,
      source: 'Amazon'
    });
  } else if (region === 'US') {
    mockLinks.push({
      label: 'Amazon Fashion US',
      url: `https://www.amazon.com/s?k=${q}&rh=n%3A7141123011`,
      source: 'Amazon'
    });
  } else if (region === 'UK') {
    mockLinks.push({
      label: 'Amazon Fashion UK',
      url: `https://www.amazon.co.uk/s?k=${q}&rh=n%3A560798`,
      source: 'Amazon'
    });
  }
  
  console.log(`✅ Generated ${mockLinks.length} mock purchase links for ${styleCategory} style in ${region}`);
  return mockLinks;
}

// Helper function to get retailer base URLs
function getRetailerBaseUrl(retailer: string, region: string): string {
  const urls: { [key: string]: { [key: string]: string } } = {
    'IN': {
      'Myntra': 'https://www.myntra.com',
      'Ajio': 'https://www.ajio.com',
      'Nykaa Fashion': 'https://fashion.nykaa.com',
      'Flipkart Fashion': 'https://www.flipkart.com/fashion',
      'Doodlage': 'https://doodlage.in',
      'B Label': 'https://blabel.in',
      'No Nasties': 'https://nonasties.in',
      'Upcycle': 'https://upcycle.in',
      'HRX': 'https://www.hrx.com',
      'Roadster': 'https://www.roadster.in',
      'Puma': 'https://in.puma.com',
      'Adidas': 'https://www.adidas.co.in',
      'Tata Cliq Luxury': 'https://www.tatacliq.com/luxury',
      'Reliance Brands': 'https://www.reliancebrands.com',
      'Luxury Lane': 'https://www.luxurylane.in'
    },
    'US': {
      'Nordstrom': 'https://www.nordstrom.com',
      'Macy\'s': 'https://www.macys.com',
      'Bloomingdale\'s': 'https://www.bloomingdales.com',
      'Saks Fifth Avenue': 'https://www.saksfifthavenue.com',
      'Reformation': 'https://www.thereformation.com',
      'Everlane': 'https://www.everlane.com',
      'Patagonia': 'https://www.patagonia.com',
      'Stella McCartney': 'https://www.stellamccartney.com',
      'Urban Outfitters': 'https://www.urbanoutfitters.com',
      'Zara': 'https://www.zara.com/us',
      'H&M': 'https://www2.hm.com/en_us',
      'Nike': 'https://www.nike.com',
      'Net-a-Porter': 'https://www.net-a-porter.com',
      'Farfetch': 'https://www.farfetch.com',
      'Bergdorf Goodman': 'https://www.bergdorfgoodman.com',
      'Barneys': 'https://www.barneys.com'
    },
    'UK': {
      'ASOS': 'https://www.asos.com',
      'Topshop': 'https://www.topshop.com',
      'River Island': 'https://www.riverisland.com',
      'New Look': 'https://www.newlook.com',
      'People Tree': 'https://www.peopletree.co.uk',
      'Thought': 'https://www.thoughtclothing.com',
      'Finisterre': 'https://finisterre.com',
      'Mud Jeans': 'https://mudjeans.com',
      'JD Sports': 'https://www.jdsports.co.uk',
      'Footasylum': 'https://www.footasylum.com',
      'Size?': 'https://www.size.co.uk',
      'Office': 'https://www.office.co.uk',
      'Selfridges': 'https://www.selfridges.com',
      'Harrods': 'https://www.harrods.com',
      'Liberty London': 'https://www.libertylondon.com',
      'Matches Fashion': 'https://www.matchesfashion.com'
    }
  };
  
  return urls[region]?.[retailer] || `https://www.${retailer.toLowerCase().replace(/\s+/g, '')}.com`;
}

// Main function to handle the where-to-buy request
async function handleWhereToBuyRequest(req: WhereToBuyRequest): Promise<WhereToBuyResponse> {
  try {
    console.log(`🚀 Processing where-to-buy request for trend ${req.aggregated_id} in region ${req.region}`);
    
    // Create Supabase client with service role for database operations
    const supabaseUrl = PROJECT_URL!;
    const supabaseServiceKey = SERVICE_ROLE_KEY!;
    
    if (!supabaseUrl || !supabaseServiceKey) {
      throw new Error('Missing Supabase environment variables');
    }
    
    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    
    // Step 1: Load aggregated trend by ID
    console.log(`📊 Loading aggregated trend: ${req.aggregated_id}`);
    const { data: trendData, error: trendError } = await supabase
      .from('aggregated_trends')
      .select('id, title, style, tags, region')
      .eq('id', req.aggregated_id)
      .single();
    
    if (trendError || !trendData) {
      throw new Error(`Failed to load aggregated trend: ${trendError?.message || 'Trend not found'}`);
    }
    
    const trend: AggregatedTrend = trendData;
    console.log(`✅ Loaded trend: ${trend.title} (${trend.style})`);
    
    // Step 2: Check if aggregated_links already exist
    console.log(`🔍 Checking for existing aggregated links...`);
    const { data: existingLinks, error: linksError } = await supabase
      .from('aggregated_links')
      .select('label, url, source')
      .eq('aggregated_id', req.aggregated_id);
    
    if (linksError) {
      console.warn(`⚠️ Error checking existing links: ${linksError.message}`);
    }
    
    if (existingLinks && existingLinks.length > 0) {
      console.log(`✅ Found ${existingLinks.length} existing links, returning cached results`);
      return {
        success: true,
        links: existingLinks.map(link => ({
          label: link.label,
          url: link.url,
          source: link.source
        })),
        status: 'Retrieved from cache',
        cached: true
      };
    }
    
    // Step 3: Generate new purchase links
    console.log(`🔄 No existing links found, generating new purchase links...`);
    const newLinks = await findPurchaseLinks(trend, req.region, req.budget);
    
    if (newLinks.length === 0) {
      console.warn(`⚠️ No purchase links generated for trend: ${trend.title}`);
      return {
        success: true,
        links: [],
        status: 'No purchase links available',
        cached: false
      };
    }
    
    // Step 4: Insert links into aggregated_links
    console.log(`💾 Inserting ${newLinks.length} new links into database...`);
    
    // (A) Check existing links to avoid duplicates (optional but nice)
    const { data: existing, error: existErr } = await supabase
      .from('aggregated_links')
      .select('url')
      .eq('aggregated_id', req.aggregated_id)

    if (existErr) throw new Error(`Select links failed: ${existErr.message}`)

    const existingUrls = new Set((existing || []).map(r => r.url))
    const toInsert = newLinks
      .filter(l => l.url && !existingUrls.has(l.url))
      .map(l => ({ 
        aggregated_id: req.aggregated_id, 
        label: l.label, 
        url: l.url, 
        source: l.source 
      }))

    // (B) Insert (no RLS issue with service role)
    if (toInsert.length) {
      const { error: upsertErr } = await supabase
        .from('aggregated_links')
        .insert(toInsert) // keep simple insert; dedupe handled above
      if (upsertErr) throw new Error(`Insert links failed: ${upsertErr.message}`)
      console.log(`✅ Successfully inserted ${toInsert.length} new links into database`);
    } else {
      console.log(`ℹ️ All links already exist in database`);
    }

    // Step 5: Return the final links list
    return {
      success: true,
      links: newLinks,
      inserted: toInsert.length,
      status: toInsert.length ? 'Inserted new links' : 'Already cached',
      cached: !toInsert.length
    };
    
  } catch (error) {
    console.error(`❌ Error in handleWhereToBuyRequest:`, error);
    return {
      success: false,
      links: [],
      status: 'Error processing request',
      cached: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}

// Main serve function for the Edge Function
// --- CORS helpers (replace with this) ---
const ALLOWED_ORIGIN = "*"; // or lock to your Lovable origin
const ALLOWED_HEADERS = [
  "authorization",
  "apikey",            // ← add this
  "x-client-info",
  "x-supabase-client",
  "content-type",
  "apollographql-client-name",
  "apollographql-client-version",
].join(", ");

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
    "Access-Control-Allow-Headers": ALLOWED_HEADERS,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
}

// in your top-level serve handler, keep this OPTIONS fast-path:
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders() });
  }

  try {
    // Check environment variables first
    if (!PROJECT_URL || !SERVICE_ROLE_KEY) {
      console.error('Missing PROJECT_URL or SERVICE_ROLE_KEY. Set via `supabase secrets set`.');
      return new Response(JSON.stringify({ success: false, error: 'Missing server secrets' }), { 
        status: 500,
        headers: { 'content-type': 'application/json', ...corsHeaders() }
      });
    }
    
    // Only allow POST requests
    if (req.method !== 'POST') {
      return new Response(
        JSON.stringify({ 
          success: false, 
          error: 'Method not allowed. Use POST.' 
        }), 
        { 
          status: 405,
          headers: { 'content-type': 'application/json', ...corsHeaders() }
        }
      );
    }
    
    // Parse request body
    const requestBody: WhereToBuyRequest = await req.json();
    
    // Validate required fields
    if (!requestBody.aggregated_id) {
      return new Response(
        JSON.stringify({ 
          success: false, 
          error: 'Missing required field: aggregated_id' 
        }), 
        { 
          status: 400,
          headers: { 'content-type': 'application/json', ...corsHeaders() }
        }
      );
    }
    
    if (!requestBody.region || !['IN', 'US', 'UK'].includes(requestBody.region)) {
      return new Response(
        JSON.stringify({ 
          success: false, 
          error: 'Invalid region. Must be IN, US, or UK.' 
        }), 
        { 
          status: 400,
          headers: { 'content-type': 'application/json', ...corsHeaders() }
        }
      );
    }
    
    // Process the request
    const result = await handleWhereToBuyRequest(requestBody);
    
    // Return response
    return new Response(
      JSON.stringify(result), 
      { 
        status: result.success ? 200 : 500,
        headers: { 'content-type': 'application/json', ...corsHeaders() }
      }
    );
    
  } catch (e) {
    console.error('❌ Unhandled error in Edge Function:', e);
    
    return new Response(
      JSON.stringify({ 
        success: false, 
        error: String(e?.message || e) 
      }), 
      { 
        status: 500,
        headers: { 'content-type': 'application/json', ...corsHeaders() }
      }
    );
  }
}); 