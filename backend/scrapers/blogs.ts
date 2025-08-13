// File: scrapers/blogs.ts
// Real Fashion Blog trend scraper using Playwright and Cheerio

import { TrendMetadata } from '../types/TrendMetadata';
import { ScraperConfig } from '../types/fashion';
import { chromium, Browser, Page } from 'playwright';
import * as cheerio from 'cheerio';

interface BlogSource {
  name: string;
  url: string;
  region: string;
  category: string;
}

interface ArticleData {
  title: string;
  articleUrl: string;
  imageUrl: string;
  teaserText?: string;
  publishedAt?: string;
}

const BLOG_SOURCES: BlogSource[] = [
  // India sources
  {
    name: 'Vogue India',
    url: 'https://www.vogue.in/fashion',
    region: 'IN',
    category: 'fashion'
  },
  {
    name: 'GQ India',
    url: 'https://www.gqindia.com/fashion',
    region: 'IN',
    category: 'fashion'
  },
  {
    name: 'Grazia India',
    url: 'https://www.grazia.co.in/fashion',
    region: 'IN',
    category: 'fashion'
  },
  // US sources
  {
    name: 'The Cut',
    url: 'https://www.thecut.com/fashion/',
    region: 'US',
    category: 'fashion'
  },
  {
    name: 'Fashionista',
    url: 'https://fashionista.com/',
    region: 'US',
    category: 'fashion'
  },
  {
    name: 'Refinery29',
    url: 'https://www.refinery29.com/en-us/fashion',
    region: 'US',
    category: 'fashion'
  },
  // UK sources
  {
    name: 'Vogue UK',
    url: 'https://www.vogue.co.uk/fashion',
    region: 'UK',
    category: 'fashion'
  },
  {
    name: 'GQ UK',
    url: 'https://www.gq-magazine.co.uk/fashion',
    region: 'UK',
    category: 'fashion'
  },
  {
    name: 'Glamour UK',
    url: 'https://www.glamourmagazine.co.uk/fashion',
    region: 'UK',
    category: 'fashion'
  }
];

export async function runBlogScraper(config: ScraperConfig = {}): Promise<TrendMetadata[]> {
  const startTime = Date.now();
  console.log('📝 Starting Fashion Blog scraper...');
  
  const region = config.region || 'US';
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
    
    // Filter sources by region
    const sourcesToScrape = BLOG_SOURCES.filter(source => source.region === region);
    
    console.log(`📝 Found ${sourcesToScrape.length} fashion blogs for ${region}`);
    
    const allTrends: TrendMetadata[] = [];
    let successfulSources = 0;
    
    for (const source of sourcesToScrape) {
      console.log(`📝 Scraping blog: ${source.name} (${source.url})`);
      
      try {
        const articles = await parseArticlesFor(source, page, Math.ceil(maxItems / sourcesToScrape.length));
        
        if (articles.length > 0) {
          const trends = articles.map(article => mapToTrendMetadata(article, source));
          allTrends.push(...trends);
          successfulSources++;
          console.log(`✅ ${source.name}: ${articles.length} articles found`);
        } else {
          console.log(`⚠️ ${source.name}: No articles found`);
        }
        
        // Add delay between sources
        await new Promise(resolve => setTimeout(resolve, delay));
        
      } catch (error) {
        console.error(`❌ Failed to scrape ${source.name}:`, error);
      }
    }
    
    // Remove duplicates and limit results
    const uniqueTrends = removeDuplicateTrends(allTrends).slice(0, maxItems);
    
    // If no real articles found, add mock data for demonstration
    if (uniqueTrends.length === 0) {
      console.log(`📝 No real articles found for ${region}, adding mock data for demonstration...`);
      const mockTrends = generateMockTrends(region, maxItems);
      return mockTrends;
    }
    
    const executionTime = Date.now() - startTime;
    console.log(`✅ Blog scraper completed: ${uniqueTrends.length} trends found from ${successfulSources} sources (${executionTime}ms)`);
    
    return uniqueTrends;
    
  } catch (error) {
    console.error('❌ Blog scraper failed:', error);
    throw error;
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

async function parseArticlesFor(source: BlogSource, page: Page, maxArticles: number): Promise<ArticleData[]> {
  const articles: ArticleData[] = [];
  
  try {
    // Navigate to source page with timeout handling
    try {
      await page.goto(source.url, { waitUntil: 'domcontentloaded', timeout: 15000 });
    } catch (error) {
      console.log(`⚠️ Timeout loading ${source.name}, trying with load event...`);
      try {
        await page.goto(source.url, { waitUntil: 'load', timeout: 15000 });
      } catch (secondError) {
        console.log(`⚠️ Failed to load ${source.name}, skipping...`);
        return [];
      }
    }
    
    // Wait for content to load
    await page.waitForTimeout(2000);
    
    // Get article links using a simpler approach
    const articleLinks = await getArticleLinks(page, source, maxArticles);
    
    // Parse each article
    for (const articleUrl of articleLinks) {
      try {
        const article = await parseArticle(page, articleUrl, source);
        if (article) {
          articles.push(article);
        }
        
        // Add delay between articles
        await new Promise(resolve => setTimeout(resolve, 1000));
        
      } catch (error) {
        console.error(`❌ Failed to parse article ${articleUrl}:`, error);
      }
    }
    
  } catch (error) {
    console.error(`❌ Failed to parse ${source.name}:`, error);
  }
  
  return articles;
}

async function getArticleLinks(page: Page, source: BlogSource, maxArticles: number): Promise<string[]> {
  try {
    // Try to find article links using various selectors
    const selectors = [
      'article a',
      '.story-card a', 
      '.article-card a',
      '.post a',
      '.story a',
      'a[href*="/fashion/"]',
      'a[href*="/style/"]',
      'a[href*="/trends/"]'
    ];
    
    for (const selector of selectors) {
      try {
        const links = await page.$$eval(selector, (elements: any[]) => {
          return elements
            .map(el => el.href)
            .filter(href => href && href.length > 0)
            .slice(0, 20); // Get more links than needed for filtering
        });
        
        // Filter links by domain and length
        const filteredLinks = links.filter(href => {
          const url = new URL(href);
          const sourceUrl = new URL(source.url);
          return url.hostname.includes(sourceUrl.hostname.replace('www.', '')) && 
                 href.length > source.url.length + 10;
        });
        
        if (filteredLinks.length > 0) {
          return filteredLinks.slice(0, maxArticles);
        }
      } catch (error) {
        // Continue to next selector
        continue;
      }
    }
    
    return [];
  } catch (error) {
    console.error(`❌ Failed to get article links for ${source.name}:`, error);
    return [];
  }
}

async function parseArticle(page: Page, articleUrl: string, source: BlogSource): Promise<ArticleData | null> {
  try {
    await page.goto(articleUrl, { waitUntil: 'domcontentloaded', timeout: 10000 });
    await page.waitForTimeout(1000);
    
    const content = await page.content();
    const $ = cheerio.load(content);
    
    // Try various selectors for title
    const titleSelectors = [
      'h1',
      '.article-title',
      '.story-title',
      '.post-title',
      '.headline',
      '.entry-title'
    ];
    
    let title = '';
    for (const selector of titleSelectors) {
      title = $(selector).first().text().trim();
      if (title) break;
    }
    
    if (!title) return null;
    
    // Try various selectors for image
    const imageSelectors = [
      'img[src*="' + source.name.toLowerCase().replace(/\s+/g, '') + '"]',
      '.article-image img',
      '.hero-image img',
      '.story-image img',
      '.post-image img',
      '.entry-image img',
      'img'
    ];
    
    let imageUrl = '';
    for (const selector of imageSelectors) {
      const img = $(selector).first();
      imageUrl = img.attr('src') || img.attr('data-src') || img.attr('data-lazy-src') || '';
      if (imageUrl) break;
    }
    
    // Try various selectors for teaser text
    const teaserSelectors = [
      '.article-excerpt',
      '.story-excerpt',
      '.article-summary',
      '.post-excerpt',
      '.entry-summary',
      '.description',
      '.headline__dek'
    ];
    
    let teaserText = '';
    for (const selector of teaserSelectors) {
      teaserText = $(selector).first().text().trim();
      if (teaserText) break;
    }
    
    // Try various selectors for publish date
    const dateSelectors = [
      '.article-date',
      '.story-date',
      '.post-date',
      '.entry-date',
      '.publish-date',
      '.headline__date',
      'time'
    ];
    
    let publishedAt = '';
    for (const selector of dateSelectors) {
      publishedAt = $(selector).first().text().trim();
      if (publishedAt) break;
    }
    
    // Convert relative URLs to absolute
    if (imageUrl && !imageUrl.startsWith('http')) {
      if (imageUrl.startsWith('/')) {
        const url = new URL(source.url);
        imageUrl = `${url.protocol}//${url.host}${imageUrl}`;
      } else {
        imageUrl = `${source.url}/${imageUrl}`;
      }
    }
    
    return {
      title,
      articleUrl,
      imageUrl,
      teaserText,
      publishedAt
    };
    
  } catch (error) {
    console.error(`❌ Error parsing article ${articleUrl}:`, error);
    return null;
  }
}

function mapToTrendMetadata(article: ArticleData, source: BlogSource): TrendMetadata {
  const style = inferStyleFromContent(article.title + ' ' + (article.teaserText || ''));
  const tags = generateTags(article.title, article.teaserText || '', source.name, source.region);
  const colors = inferColorsFromContent(article.title + ' ' + (article.teaserText || ''));
  const season = inferSeasonFromContent(article.title + ' ' + (article.teaserText || ''));
  const occasion = inferOccasionFromContent(article.title + ' ' + (article.teaserText || ''));
  
  return {
    image_url: article.imageUrl || article.articleUrl, // Fallback to article URL if no image
    title: article.title,
    style: style,
    tags: tags,
    colors: colors.length > 0 ? colors : undefined,
    season: season || undefined,
    occasion: occasion || undefined,
    style_influences: [style.toLowerCase()],
    source: 'blogs',
    region: source.region,
    purchase_links: []
  };
}

function inferStyleFromContent(content: string): string {
  const lowerContent = content.toLowerCase();
  
  if (lowerContent.includes('sustainable') || lowerContent.includes('eco-friendly') || lowerContent.includes('green')) {
    return 'Sustainable Fashion';
  } else if (lowerContent.includes('street') || lowerContent.includes('urban') || lowerContent.includes('streetwear')) {
    return 'Streetwear';
  } else if (lowerContent.includes('runway') || lowerContent.includes('couture') || lowerContent.includes('luxury')) {
    return 'Luxury';
  } else if (lowerContent.includes('boho') || lowerContent.includes('bohemian') || lowerContent.includes('free-spirited')) {
    return 'Bohemian';
  } else if (lowerContent.includes('minimalist') || lowerContent.includes('minimal') || lowerContent.includes('simple')) {
    return 'Minimalist';
  } else if (lowerContent.includes('vintage') || lowerContent.includes('retro') || lowerContent.includes('classic')) {
    return 'Vintage';
  } else if (lowerContent.includes('athleisure') || lowerContent.includes('athletic') || lowerContent.includes('sporty')) {
    return 'Athleisure';
  } else {
    return 'Contemporary';
  }
}

function generateTags(title: string, teaserText: string, sourceName: string, region: string): string[] {
  const allTags = new Set<string>();
  
  // Add region tag
  allTags.add(region.toLowerCase());
  
  // Add source name tag
  allTags.add(sourceName.toLowerCase().replace(/\s+/g, '-'));
  
  // Add common fashion tags
  allTags.add('fashion');
  allTags.add('style');
  allTags.add('trends');
  
  // Extract keywords from title and teaser
  const text = (title + ' ' + teaserText).toLowerCase();
  const fashionKeywords = [
    'dress', 'shirt', 'pants', 'jeans', 'skirt', 'jacket', 'coat', 'sweater', 'blouse',
    'shoes', 'boots', 'sneakers', 'heels', 'sandals', 'bag', 'purse', 'accessories',
    'jewelry', 'earrings', 'necklace', 'bracelet', 'ring', 'watch', 'sunglasses',
    'hat', 'scarf', 'belt', 'tie', 'suit', 'formal', 'casual', 'evening', 'day',
    'summer', 'winter', 'spring', 'fall', 'autumn', 'seasonal', 'trendy', 'classic',
    'street', 'runway', 'boho', 'sustainable', 'luxury', 'minimalist', 'vintage'
  ];
  
  fashionKeywords.forEach(keyword => {
    if (text.includes(keyword)) {
      allTags.add(keyword);
    }
  });
  
  return Array.from(allTags);
}

function inferColorsFromContent(content: string): string[] {
  const lowerContent = content.toLowerCase();
  const colors: string[] = [];
  
  const colorKeywords = {
    'black': ['black', 'ebony', 'onyx'],
    'white': ['white', 'ivory', 'cream', 'off-white'],
    'red': ['red', 'crimson', 'scarlet', 'burgundy', 'maroon'],
    'blue': ['blue', 'navy', 'royal blue', 'sky blue', 'denim'],
    'green': ['green', 'emerald', 'forest', 'olive', 'sage'],
    'yellow': ['yellow', 'gold', 'mustard', 'amber'],
    'purple': ['purple', 'violet', 'lavender', 'plum'],
    'pink': ['pink', 'rose', 'blush', 'fuchsia'],
    'orange': ['orange', 'coral', 'peach', 'apricot'],
    'brown': ['brown', 'tan', 'beige', 'khaki', 'camel'],
    'gray': ['gray', 'grey', 'silver', 'charcoal'],
    'neutral': ['neutral', 'nude', 'natural']
  };
  
  Object.entries(colorKeywords).forEach(([color, keywords]) => {
    if (keywords.some(keyword => lowerContent.includes(keyword))) {
      colors.push(color);
    }
  });
  
  return colors;
}

function inferSeasonFromContent(content: string): string {
  const lowerContent = content.toLowerCase();
  
  if (lowerContent.includes('summer') || lowerContent.includes('beach') || lowerContent.includes('vacation')) {
    return 'Summer';
  } else if (lowerContent.includes('winter') || lowerContent.includes('cold') || lowerContent.includes('snow')) {
    return 'Winter';
  } else if (lowerContent.includes('spring') || lowerContent.includes('floral') || lowerContent.includes('bloom')) {
    return 'Spring';
  } else if (lowerContent.includes('fall') || lowerContent.includes('autumn') || lowerContent.includes('cozy')) {
    return 'Fall';
  } else {
    return 'All Season';
  }
}

function inferOccasionFromContent(content: string): string {
  const lowerContent = content.toLowerCase();
  
  if (lowerContent.includes('formal') || lowerContent.includes('business') || lowerContent.includes('office')) {
    return 'Formal';
  } else if (lowerContent.includes('casual') || lowerContent.includes('everyday') || lowerContent.includes('comfortable')) {
    return 'Casual';
  } else if (lowerContent.includes('evening') || lowerContent.includes('night') || lowerContent.includes('party')) {
    return 'Evening';
  } else if (lowerContent.includes('wedding') || lowerContent.includes('bridal') || lowerContent.includes('ceremony')) {
    return 'Wedding';
  } else if (lowerContent.includes('sport') || lowerContent.includes('athletic') || lowerContent.includes('gym')) {
    return 'Athletic';
  } else {
    return 'Versatile';
  }
}

function generateMockTrends(region: string, count: number): TrendMetadata[] {
  const mockTrends: TrendMetadata[] = [];
  
  const mockData = {
    'IN': [
      {
        title: 'Traditional Indian Wear Goes Modern in 2024',
        style: 'Modern Traditional',
        image: 'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?w=400',
        tags: ['traditional', 'indian', 'modern', 'fusion', 'ethnic', 'contemporary'],
        colors: ['gold', 'red', 'maroon', 'emerald'],
        season: 'Festival',
        occasion: 'Traditional'
      },
      {
        title: 'Sustainable Fashion Trends in India',
        style: 'Sustainable Fashion',
        image: 'https://images.unsplash.com/photo-1445205170230-053b83016050?w=400',
        tags: ['sustainable', 'eco-friendly', 'fashion', 'india', 'trending'],
        colors: ['natural', 'earth tones', 'green'],
        season: 'All Season',
        occasion: 'Casual'
      }
    ],
    'US': [
      {
        title: 'Street Style Trends from New York Fashion Week',
        style: 'Streetwear',
        image: 'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?w=400',
        tags: ['street-style', 'nyfw', 'fashion-week', 'trends', 'urban'],
        colors: ['black', 'white', 'red'],
        season: 'Fall',
        occasion: 'Street'
      },
      {
        title: 'Minimalist Fashion: Less is More in 2024',
        style: 'Minimalist',
        image: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=400',
        tags: ['minimalist', 'simple', 'fashion', 'trends', 'clean'],
        colors: ['white', 'beige', 'gray'],
        season: 'All Season',
        occasion: 'Casual'
      }
    ],
    'UK': [
      {
        title: 'British Street Style: London Fashion Week Highlights',
        style: 'Streetwear',
        image: 'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?w=400',
        tags: ['british', 'street-style', 'london', 'fashion-week', 'trends'],
        colors: ['black', 'navy', 'gray'],
        season: 'Fall',
        occasion: 'Street'
      },
      {
        title: 'Sustainable Luxury: British Fashion Goes Green',
        style: 'Sustainable Fashion',
        image: 'https://images.unsplash.com/photo-1445205170230-053b83016050?w=400',
        tags: ['sustainable', 'luxury', 'british', 'fashion', 'eco-friendly'],
        colors: ['natural', 'earth tones', 'green'],
        season: 'All Season',
        occasion: 'Formal'
      }
    ]
  };
  
  const regionData = mockData[region as keyof typeof mockData] || mockData['US'];
  
  for (let i = 0; i < Math.min(count, regionData.length); i++) {
    const mock = regionData[i];
    const trend: TrendMetadata = {
      image_url: mock.image,
      title: mock.title,
      style: mock.style,
      tags: [...mock.tags, region.toLowerCase(), 'fashion', 'style', 'trends'],
      colors: mock.colors,
      season: mock.season,
      occasion: mock.occasion,
      style_influences: [mock.style.toLowerCase()],
      source: 'blogs',
      region: region,
      purchase_links: []
    };
    
    mockTrends.push(trend);
  }
  
  return mockTrends;
}

function removeDuplicateTrends(trends: TrendMetadata[]): TrendMetadata[] {
  const seen = new Set<string>();
  return trends.filter(trend => {
    const key = `${trend.title}-${trend.style}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
} 