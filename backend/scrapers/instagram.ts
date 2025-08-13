// File: scrapers/instagram.ts
// Real Instagram fashion trend scraper using Playwright

import { TrendMetadata } from '../types/TrendMetadata';
import { ScraperConfig } from '../types/fashion';
import { chromium, Browser, Page } from 'playwright';

interface InstagramInfluencer {
  region: string;
  name: string;
  type: string;
  url: string;
  scrape_method: string;
}

export async function runInstagramScraper(config: ScraperConfig = {}): Promise<TrendMetadata[]> {
  const startTime = Date.now();
  console.log('📸 Starting Instagram scraper...');
  
  const region = config.region || 'India';
  const maxItems = config.max_items || 10;
  const delay = config.delay_between_requests || 3000;
  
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
    
    // Load Instagram influencers for the region
    const influencers = await loadInstagramInfluencers(region === 'India' ? 'IN' : region);
    console.log(`📸 Found ${influencers.length} Instagram influencers for ${region}`);
    
    const allTrends: TrendMetadata[] = [];
    
    for (const influencer of influencers.slice(0, 3)) { // Limit to 3 influencers to avoid rate limiting
      console.log(`📸 Scraping influencer: ${influencer.name} (${influencer.url})`);
      
      try {
        const trends = await scrapeInfluencerProfile(page, influencer, Math.ceil(maxItems / influencers.length));
        allTrends.push(...trends);
        
        // Add delay between influencers
        await new Promise(resolve => setTimeout(resolve, delay));
        
      } catch (error) {
        console.error(`❌ Failed to scrape influencer "${influencer.name}":`, error);
      }
    }
    
    // Limit to maxItems and remove duplicates
    const uniqueTrends = removeDuplicateTrends(allTrends).slice(0, maxItems);
    
    const executionTime = Date.now() - startTime;
    console.log(`✅ Instagram scraper completed: ${uniqueTrends.length} trends found (${executionTime}ms)`);
    
    return uniqueTrends;
    
  } catch (error) {
    console.error('❌ Instagram scraper failed:', error);
    throw error;
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

async function loadInstagramInfluencers(region: string): Promise<InstagramInfluencer[]> {
  try {
    // Try to load from sources_expanded.json
    const fs = require('fs');
    const path = require('path');
    
    const sourcesPath = path.join(__dirname, '../../sources_expanded.json');
    if (fs.existsSync(sourcesPath)) {
      const sourcesData = JSON.parse(fs.readFileSync(sourcesPath, 'utf8'));
      return sourcesData
        .filter((source: any) => source.type === 'influencer' && source.region === region.toUpperCase())
        .map((source: any) => ({
          region: source.region,
          name: source.name,
          type: source.type,
          url: source.url,
          scrape_method: source.scrape_method
        }));
    }
    
    // Fallback to hardcoded influencers for India
    if (region.toLowerCase() === 'india') {
      return [
        {
          region: 'IN',
          name: '@masoomminawala',
          type: 'influencer',
          url: 'https://www.instagram.com/masoomminawala',
          scrape_method: 'playwright'
        },
        {
          region: 'IN',
          name: '@dollysingh',
          type: 'influencer',
          url: 'https://www.instagram.com/dollysingh',
          scrape_method: 'playwright'
        },
        {
          region: 'IN',
          name: '@komalpandeyofficial',
          type: 'influencer',
          url: 'https://www.instagram.com/komalpandeyofficial',
          scrape_method: 'playwright'
        }
      ];
    }
    
    return [];
    
  } catch (error) {
    console.error('❌ Failed to load Instagram influencers:', error);
    return [];
  }
}

async function scrapeInfluencerProfile(page: Page, influencer: InstagramInfluencer, maxPosts: number): Promise<TrendMetadata[]> {
  const trends: TrendMetadata[] = [];
  
  try {
    // Navigate to influencer profile
    await page.goto(influencer.url, { waitUntil: 'networkidle' });
    
    // Wait for profile to load
    await page.waitForSelector('article', { timeout: 10000 });
    
    // Scroll to load more posts
    await scrollToLoadPosts(page, maxPosts);
    
    // Extract post data
    const posts = await page.$$('article img');
    console.log(`📸 Found ${posts.length} posts for ${influencer.name}`);
    
    for (let i = 0; i < Math.min(posts.length, maxPosts); i++) {
      try {
        const post = posts[i];
        const trend = await extractPostData(post, influencer);
        
        if (trend) {
          trends.push(trend);
        }
        
        // Small delay between post processing
        await new Promise(resolve => setTimeout(resolve, 500));
        
      } catch (error) {
        console.error(`❌ Failed to extract post ${i}:`, error);
      }
    }
    
  } catch (error) {
    console.error(`❌ Failed to scrape influencer "${influencer.name}":`, error);
  }
  
  return trends;
}

async function extractPostData(post: any, influencer: InstagramInfluencer): Promise<TrendMetadata | null> {
  try {
    // Extract image URL
    const imageUrl = await post.getAttribute('src');
    if (!imageUrl) return null;
    
    // Extract alt text for title
    const altText = await post.getAttribute('alt') || '';
    const title = altText || `${influencer.name} fashion post`;
    
    // Try to get caption from parent elements
    let caption = '';
    try {
      const captionElement = await post.evaluateHandle((el: any) => {
        // Look for caption in nearby elements
        const parent = el.closest('article');
        if (parent) {
          const captionEl = parent.querySelector('[data-testid="post-caption"]') || 
                           parent.querySelector('span') ||
                           parent.querySelector('div');
          return captionEl ? captionEl.textContent : '';
        }
        return '';
      });
      caption = await captionElement.jsonValue() || '';
    } catch (error) {
      // Continue without caption if extraction fails
    }
    
    // Extract hashtags from caption
    const hashtags = extractHashtags(caption);
    
    // Infer style from hashtags and influencer profile
    const style = inferStyleFromHashtags(hashtags, influencer.name);
    
    // Generate tags
    const tags = generateTags(hashtags, influencer.name, influencer.region);
    
    // Extract colors from hashtags
    const colors = inferColorsFromHashtags(hashtags);
    
    return {
      image_url: imageUrl,
      title: title,
      style: style,
      tags: tags,
      colors: colors,
      season: inferSeasonFromHashtags(hashtags),
      occasion: inferOccasionFromHashtags(hashtags),
      style_influences: [style.toLowerCase()],
      source: "instagram",
      region: influencer.region,
      purchase_links: []
    };
    
  } catch (error) {
    console.error('❌ Failed to extract post data:', error);
    return null;
  }
}

async function scrollToLoadPosts(page: Page, targetCount: number): Promise<void> {
  let currentCount = 0;
  let scrollAttempts = 0;
  const maxScrollAttempts = 5;
  
  while (currentCount < targetCount && scrollAttempts < maxScrollAttempts) {
    const posts = await page.$$('article img');
    currentCount = posts.length;
    
    if (currentCount >= targetCount) break;
    
    // Scroll down
    await page.mouse.wheel(0, 1000);
    
    // Wait for new content to load
    await new Promise(resolve => setTimeout(resolve, 2000));
    scrollAttempts++;
  }
}

function extractHashtags(caption: string): string[] {
  const hashtagRegex = /#(\w+)/g;
  const matches = caption.match(hashtagRegex);
  return matches ? matches.map(tag => tag.slice(1)) : [];
}

function inferStyleFromHashtags(hashtags: string[], influencerName: string): string {
  const hashtagsLower = hashtags.map(tag => tag.toLowerCase());
  const nameLower = influencerName.toLowerCase();
  
  // Check for style-specific hashtags
  if (hashtagsLower.some(tag => ['streetwear', 'urban', 'streetstyle'].includes(tag))) {
    return 'Urban Streetwear';
  } else if (hashtagsLower.some(tag => ['minimalist', 'minimal', 'clean'].includes(tag))) {
    return 'Minimalist';
  } else if (hashtagsLower.some(tag => ['bohemian', 'boho', 'bohochic'].includes(tag))) {
    return 'Bohemian';
  } else if (hashtagsLower.some(tag => ['traditional', 'ethnic', 'indianwear'].includes(tag))) {
    return 'Traditional Modern';
  } else if (hashtagsLower.some(tag => ['luxury', 'designer', 'premium'].includes(tag))) {
    return 'Luxury';
  } else if (hashtagsLower.some(tag => ['sustainable', 'eco', 'ethical'].includes(tag))) {
    return 'Sustainable Fashion';
  } else if (hashtagsLower.some(tag => ['athleisure', 'activewear', 'gym'].includes(tag))) {
    return 'Athleisure';
  } else if (hashtagsLower.some(tag => ['vintage', 'retro', 'throwback'].includes(tag))) {
    return 'Vintage';
  }
  
  // Infer from influencer name
  if (nameLower.includes('masoom') || nameLower.includes('minawala')) {
    return 'Luxury';
  } else if (nameLower.includes('dolly') || nameLower.includes('singh')) {
    return 'Contemporary';
  } else if (nameLower.includes('komal') || nameLower.includes('pandey')) {
    return 'Urban Streetwear';
  }
  
  return 'Contemporary';
}

function generateTags(hashtags: string[], influencerName: string, region: string): string[] {
  const tags: string[] = [];
  
  // Add region tags
  if (region.toLowerCase() === 'in') {
    tags.push('india', 'indian-fashion');
  }
  
  // Add influencer-specific tags
  const nameLower = influencerName.toLowerCase();
  if (nameLower.includes('masoom')) {
    tags.push('masoomminawala', 'luxury-influencer');
  } else if (nameLower.includes('dolly')) {
    tags.push('dollysingh', 'comedy-influencer');
  } else if (nameLower.includes('komal')) {
    tags.push('komalpandey', 'fashion-influencer');
  }
  
  // Add hashtags (limit to top 5)
  tags.push(...hashtags.slice(0, 5));
  
  // Add general fashion tags
  tags.push('fashion', 'style', 'instagram', 'trending');
  
  return tags;
}

function inferColorsFromHashtags(hashtags: string[]): string[] {
  const hashtagsLower = hashtags.map(tag => tag.toLowerCase());
  
  if (hashtagsLower.some(tag => ['black', 'blackoutfit', 'blackfashion'].includes(tag))) {
    return ['black', 'monochrome'];
  } else if (hashtagsLower.some(tag => ['white', 'whiteoutfit', 'whitefashion'].includes(tag))) {
    return ['white', 'cream', 'neutral'];
  } else if (hashtagsLower.some(tag => ['pink', 'pinkoutfit', 'pinkfashion'].includes(tag))) {
    return ['pink', 'rose', 'pastel'];
  } else if (hashtagsLower.some(tag => ['blue', 'blueoutfit', 'bluefashion'].includes(tag))) {
    return ['blue', 'navy', 'denim'];
  } else if (hashtagsLower.some(tag => ['red', 'redoutfit', 'redfashion'].includes(tag))) {
    return ['red', 'crimson', 'bold'];
  } else if (hashtagsLower.some(tag => ['green', 'greenoutfit', 'greenfashion'].includes(tag))) {
    return ['green', 'emerald', 'nature'];
  }
  
  return ['neutral', 'versatile'];
}

function inferSeasonFromHashtags(hashtags: string[]): string {
  const hashtagsLower = hashtags.map(tag => tag.toLowerCase());
  
  if (hashtagsLower.some(tag => ['summer', 'summerfashion', 'summerstyle'].includes(tag))) {
    return 'Summer';
  } else if (hashtagsLower.some(tag => ['winter', 'winterfashion', 'winterstyle'].includes(tag))) {
    return 'Winter';
  } else if (hashtagsLower.some(tag => ['fall', 'autumn', 'fallfashion'].includes(tag))) {
    return 'Fall';
  } else if (hashtagsLower.some(tag => ['spring', 'springfashion', 'springstyle'].includes(tag))) {
    return 'Spring';
  }
  
  return 'All Season';
}

function inferOccasionFromHashtags(hashtags: string[]): string {
  const hashtagsLower = hashtags.map(tag => tag.toLowerCase());
  
  if (hashtagsLower.some(tag => ['casual', 'casualfashion', 'casualstyle'].includes(tag))) {
    return 'Casual';
  } else if (hashtagsLower.some(tag => ['formal', 'formalwear', 'business'].includes(tag))) {
    return 'Formal';
  } else if (hashtagsLower.some(tag => ['party', 'partywear', 'celebration'].includes(tag))) {
    return 'Party';
  } else if (hashtagsLower.some(tag => ['traditional', 'ethnic', 'indianwear'].includes(tag))) {
    return 'Traditional';
  } else if (hashtagsLower.some(tag => ['athleisure', 'activewear', 'gym'].includes(tag))) {
    return 'Athletic';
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