// File: scrapers/pinterest.ts
// Real Pinterest fashion trend scraper using Playwright

import { TrendMetadata } from '../types/TrendMetadata';
import { ScraperConfig } from '../types/fashion';
import { chromium, Browser, Page } from 'playwright';

export async function runPinterestScraper(config: ScraperConfig = {}): Promise<TrendMetadata[]> {
  const startTime = Date.now();
  console.log('📌 Starting Pinterest scraper...');
  
  const region = config.region || 'India';
  const maxItems = config.max_items || 10;
  const delay = config.delay_between_requests || 2000;
  
  let browser: Browser | null = null;
  
  try {
    // Launch browser
    browser = await chromium.launch({ 
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    });
    
    const context = await browser.newContext({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      viewport: { width: 1920, height: 1080 }
    });
    
    const page = await context.newPage();
    
    // Generate search keywords based on region
    const searchKeywords = generateSearchKeywords(region);
    const allTrends: TrendMetadata[] = [];
    
    for (const keyword of searchKeywords) {
      console.log(`🔍 Searching Pinterest for: "${keyword}"`);
      
      try {
        const trends = await scrapePinterestKeyword(page, keyword, region, Math.ceil(maxItems / searchKeywords.length));
        allTrends.push(...trends);
        
        // Add delay between searches
        await new Promise(resolve => setTimeout(resolve, delay));
        
      } catch (error) {
        console.error(`❌ Failed to scrape keyword "${keyword}":`, error);
      }
    }
    
    // Limit to maxItems and remove duplicates
    const uniqueTrends = removeDuplicateTrends(allTrends).slice(0, maxItems);
    
    const executionTime = Date.now() - startTime;
    console.log(`✅ Pinterest scraper completed: ${uniqueTrends.length} trends found (${executionTime}ms)`);
    
    return uniqueTrends;
    
  } catch (error) {
    console.error('❌ Pinterest scraper failed:', error);
    throw error;
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

async function scrapePinterestKeyword(page: Page, keyword: string, region: string, maxItems: number): Promise<TrendMetadata[]> {
  const trends: TrendMetadata[] = [];
  
  try {
    // Navigate to Pinterest search
    const searchUrl = `https://www.pinterest.com/search/pins/?q=${encodeURIComponent(keyword)}`;
    await page.goto(searchUrl, { waitUntil: 'networkidle' });
    
    // Wait for pins to load
    await page.waitForSelector('[data-test-id="pin"]', { timeout: 10000 });
    
    // Scroll to load more pins
    await scrollToLoadPins(page, maxItems);
    
    // Extract pin data
    const pins = await page.$$('[data-test-id="pin"]');
    console.log(`📌 Found ${pins.length} pins for "${keyword}"`);
    
    for (let i = 0; i < Math.min(pins.length, maxItems); i++) {
      try {
        const pin = pins[i];
        const trend = await extractPinData(pin, keyword, region);
        
        if (trend) {
          trends.push(trend);
        }
        
        // Small delay between pin processing
        await new Promise(resolve => setTimeout(resolve, 500));
        
      } catch (error) {
        console.error(`❌ Failed to extract pin ${i}:`, error);
      }
    }
    
  } catch (error) {
    console.error(`❌ Failed to scrape keyword "${keyword}":`, error);
  }
  
  return trends;
}

async function extractPinData(pin: any, keyword: string, region: string): Promise<TrendMetadata | null> {
  try {
    // Extract image URL
    const imgElement = await pin.$('img');
    if (!imgElement) return null;
    
    const imageUrl = await imgElement.getAttribute('src');
    if (!imageUrl) return null;
    
    // Extract title/alt text
    const altText = await imgElement.getAttribute('alt') || '';
    const title = altText || `${keyword} fashion trend`;
    
    // Extract link for more details
    const linkElement = await pin.$('a');
    const pinUrl = linkElement ? await linkElement.getAttribute('href') : null;
    
    // Get additional details if pin URL is available
    let tags: string[] = [];
    let style = '';
    
    if (pinUrl) {
      try {
        const details = await extractPinDetails(pinUrl);
        tags = details.tags;
        style = details.style;
      } catch (error) {
        // Continue with basic data if detailed extraction fails
      }
    }
    
    // Fallback to keyword-based extraction
    if (!style) {
      style = inferStyleFromKeyword(keyword);
    }
    
    if (tags.length === 0) {
      tags = extractTagsFromKeyword(keyword);
    }
    
    // Extract colors from image (basic inference)
    const colors = inferColorsFromKeyword(keyword);
    
    return {
      image_url: imageUrl,
      title: title,
      style: style,
      tags: tags,
      colors: colors,
      season: inferSeasonFromKeyword(keyword),
      occasion: inferOccasionFromKeyword(keyword),
      style_influences: [style.toLowerCase()],
      source: "pinterest",
      region: region,
      purchase_links: []
    };
    
  } catch (error) {
    console.error('❌ Failed to extract pin data:', error);
    return null;
  }
}

async function extractPinDetails(pinUrl: string): Promise<{ tags: string[], style: string }> {
  // This would navigate to the pin page and extract detailed information
  // For now, return basic data to avoid rate limiting
  return {
    tags: [],
    style: ''
  };
}

async function scrollToLoadPins(page: Page, targetCount: number): Promise<void> {
  let currentCount = 0;
  let scrollAttempts = 0;
  const maxScrollAttempts = 5;
  
  while (currentCount < targetCount && scrollAttempts < maxScrollAttempts) {
    const pins = await page.$$('[data-test-id="pin"]');
    currentCount = pins.length;
    
    if (currentCount >= targetCount) break;
    
    // Scroll down
    await page.mouse.wheel(0, 1000);
    
    // Wait for new content to load
    await new Promise(resolve => setTimeout(resolve, 2000));
    scrollAttempts++;
  }
}

function generateSearchKeywords(region: string): string[] {
  const baseKeywords = [
    `${region} fashion 2025`,
    `${region} streetwear`,
    `${region} fashion trends`,
    `${region} style`,
    `${region} fashion inspiration`
  ];
  
  // Add region-specific keywords
  if (region.toLowerCase() === 'india') {
    baseKeywords.push(
      'Delhi fashion',
      'Mumbai style',
      'Indian streetwear',
      'Bollywood fashion',
      'Indian traditional modern'
    );
  } else if (region.toLowerCase() === 'us') {
    baseKeywords.push(
      'US fashion trends',
      'American streetwear',
      'NYC fashion',
      'LA style',
      'US fashion 2025'
    );
  } else if (region.toLowerCase() === 'uk') {
    baseKeywords.push(
      'UK fashion trends',
      'London style',
      'British fashion',
      'UK streetwear',
      'UK fashion 2025'
    );
  }
  
  return baseKeywords.slice(0, 3); // Limit to 3 keywords to avoid rate limiting
}

function inferStyleFromKeyword(keyword: string): string {
  const keywordLower = keyword.toLowerCase();
  
  if (keywordLower.includes('streetwear') || keywordLower.includes('urban')) {
    return 'Urban Streetwear';
  } else if (keywordLower.includes('minimalist') || keywordLower.includes('clean')) {
    return 'Minimalist';
  } else if (keywordLower.includes('bohemian') || keywordLower.includes('boho')) {
    return 'Bohemian';
  } else if (keywordLower.includes('traditional') || keywordLower.includes('ethnic')) {
    return 'Traditional Modern';
  } else if (keywordLower.includes('luxury') || keywordLower.includes('designer')) {
    return 'Luxury';
  } else if (keywordLower.includes('sustainable') || keywordLower.includes('eco')) {
    return 'Sustainable Fashion';
  } else if (keywordLower.includes('athleisure') || keywordLower.includes('active')) {
    return 'Athleisure';
  } else if (keywordLower.includes('vintage') || keywordLower.includes('retro')) {
    return 'Vintage';
  }
  
  return 'Contemporary';
}

function extractTagsFromKeyword(keyword: string): string[] {
  const tags: string[] = [];
  const keywordLower = keyword.toLowerCase();
  
  // Extract region
  if (keywordLower.includes('india') || keywordLower.includes('indian')) {
    tags.push('india', 'indian-fashion');
  } else if (keywordLower.includes('delhi')) {
    tags.push('delhi', 'india');
  } else if (keywordLower.includes('mumbai')) {
    tags.push('mumbai', 'india');
  }
  
  // Extract style keywords
  if (keywordLower.includes('streetwear')) {
    tags.push('streetwear', 'urban', 'casual');
  } else if (keywordLower.includes('minimalist')) {
    tags.push('minimalist', 'clean', 'simple');
  } else if (keywordLower.includes('bohemian')) {
    tags.push('bohemian', 'boho', 'free-spirited');
  } else if (keywordLower.includes('traditional')) {
    tags.push('traditional', 'ethnic', 'cultural');
  }
  
  // Add year
  if (keywordLower.includes('2025')) {
    tags.push('2025', 'trending');
  }
  
  // Add general fashion tags
  tags.push('fashion', 'style', 'trending');
  
  return tags;
}

function inferColorsFromKeyword(keyword: string): string[] {
  const keywordLower = keyword.toLowerCase();
  
  if (keywordLower.includes('streetwear') || keywordLower.includes('urban')) {
    return ['black', 'navy', 'grey', 'white'];
  } else if (keywordLower.includes('minimalist')) {
    return ['beige', 'white', 'cream', 'grey'];
  } else if (keywordLower.includes('bohemian')) {
    return ['floral', 'pastel', 'earth-tones', 'white'];
  } else if (keywordLower.includes('traditional')) {
    return ['gold', 'red', 'maroon', 'emerald'];
  } else if (keywordLower.includes('sustainable')) {
    return ['natural', 'earth-tones', 'green', 'brown'];
  }
  
  return ['neutral', 'versatile'];
}

function inferSeasonFromKeyword(keyword: string): string {
  const keywordLower = keyword.toLowerCase();
  
  if (keywordLower.includes('summer')) {
    return 'Summer';
  } else if (keywordLower.includes('winter')) {
    return 'Winter';
  } else if (keywordLower.includes('fall') || keywordLower.includes('autumn')) {
    return 'Fall';
  } else if (keywordLower.includes('spring')) {
    return 'Spring';
  }
  
  return 'All Season';
}

function inferOccasionFromKeyword(keyword: string): string {
  const keywordLower = keyword.toLowerCase();
  
  if (keywordLower.includes('streetwear') || keywordLower.includes('casual')) {
    return 'Casual';
  } else if (keywordLower.includes('traditional') || keywordLower.includes('ethnic')) {
    return 'Traditional';
  } else if (keywordLower.includes('athleisure') || keywordLower.includes('active')) {
    return 'Athletic';
  } else if (keywordLower.includes('luxury') || keywordLower.includes('designer')) {
    return 'Formal';
  }
  
  return 'Casual';
}

function removeDuplicateTrends(trends: TrendMetadata[]): TrendMetadata[] {
  const seen = new Set<string>();
  return trends.filter(trend => {
    const key = `${trend.title}-${trend.style}-${trend.source}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
} 