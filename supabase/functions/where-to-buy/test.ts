// File: supabase/functions/where-to-buy/test.ts
// Test script for the where-to-buy edge function

// Mock data for testing
const mockTrends = {
  'trend-123': {
    id: 'trend-123',
    title: 'Sustainable Fashion Trends in India',
    style: 'Sustainable Fashion',
    tags: ['sustainable', 'eco-friendly', 'fashion', 'india', 'trending'],
    region: 'IN'
  },
  'trend-456': {
    id: 'trend-456',
    title: 'Street Style in London',
    style: 'Streetwear',
    tags: ['street', 'style', 'fashion', 'uk', 'urban'],
    region: 'UK'
  },
  'trend-789': {
    id: 'trend-789',
    title: 'Luxury Fashion in New York',
    style: 'Luxury Fashion',
    tags: ['luxury', 'premium', 'fashion', 'us', 'high-end'],
    region: 'US'
  }
};

// Mock function to simulate the edge function behavior
async function testWhereToBuy(aggregatedId: string, region: 'IN' | 'US' | 'UK', budget?: number) {
  console.log(`🧪 Testing where-to-buy for trend ${aggregatedId} in region ${region}`);
  
  // Simulate loading trend data
  const trend = mockTrends[aggregatedId as keyof typeof mockTrends];
  if (!trend) {
    console.error(`❌ Trend not found: ${aggregatedId}`);
    return null;
  }
  
  console.log(`📊 Loaded trend: ${trend.title} (${trend.style})`);
  
  // Simulate checking for existing links (mock cache miss)
  console.log(`🔍 Checking for existing aggregated links...`);
  console.log(`⚠️ No existing links found, generating new purchase links...`);
  
  // Generate mock purchase links
  const links = await generateMockPurchaseLinks(trend, region, budget);
  
  console.log(`✅ Generated ${links.length} purchase links`);
  console.log(`💾 Simulating database insert into aggregated_links...`);
  
  return {
    success: true,
    links: links,
    status: 'Generated new purchase links',
    cached: false
  };
}

// Mock function to generate purchase links (same logic as edge function)
async function generateMockPurchaseLinks(trend: any, region: string, budget?: number) {
  console.log(`🔍 Finding purchase links for trend: ${trend.title} (${region})`);
  
  const mockLinks: any[] = [];
  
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
  const tagsLower = trend.tags.map((tag: string) => tag.toLowerCase());
  
  if (styleLower.includes('sustainable') || styleLower.includes('eco') || tagsLower.some((tag: string) => tag.includes('sustainable') || tag.includes('eco'))) {
    styleCategory = 'sustainable';
  } else if (styleLower.includes('street') || styleLower.includes('urban') || tagsLower.some((tag: string) => tag.includes('street') || tag.includes('urban'))) {
    styleCategory = 'streetwear';
  } else if (styleLower.includes('luxury') || styleLower.includes('premium') || tagsLower.some((tag: string) => tag.includes('luxury') || tag.includes('premium'))) {
    styleCategory = 'luxury';
  }
  
  console.log(`🎯 Detected style category: ${styleCategory}`);
  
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
      url: `${baseUrl}/search?q=${encodeURIComponent(trend.title)}`,
      source: retailer
    });
  }
  
  // Add Amazon marketplace link
  if (region === 'IN') {
    mockLinks.push({
      label: 'Amazon Fashion India',
      url: `https://www.amazon.in/s?k=${encodeURIComponent(trend.title)}&rh=n%3A1571271031`,
      source: 'Amazon'
    });
  } else if (region === 'US') {
    mockLinks.push({
      label: 'Amazon Fashion US',
      url: `https://www.amazon.com/s?k=${encodeURIComponent(trend.title)}&rh=n%3A7141123011`,
      source: 'Amazon'
    });
  } else if (region === 'UK') {
    mockLinks.push({
      label: 'Amazon Fashion UK',
      url: `https://www.amazon.co.uk/s?k=${encodeURIComponent(trend.title)}&rh=n%3A560798`,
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

// Test scenarios
async function runTests() {
  console.log('🧪 Running Where-to-Buy Edge Function Tests\n');
  
  // Test 1: Sustainable Fashion in India
  console.log('='.repeat(60));
  console.log('Test 1: Sustainable Fashion in India');
  console.log('='.repeat(60));
  const result1 = await testWhereToBuy('trend-123', 'IN');
  if (result1) {
    console.log('\n📋 Result:');
    console.log(JSON.stringify(result1, null, 2));
  }
  
  console.log('\n');
  
  // Test 2: Street Style in UK
  console.log('='.repeat(60));
  console.log('Test 2: Street Style in UK');
  console.log('='.repeat(60));
  const result2 = await testWhereToBuy('trend-456', 'UK');
  if (result2) {
    console.log('\n📋 Result:');
    console.log(JSON.stringify(result2, null, 2));
  }
  
  console.log('\n');
  
  // Test 3: Luxury Fashion in US
  console.log('='.repeat(60));
  console.log('Test 3: Luxury Fashion in US');
  console.log('='.repeat(60));
  const result3 = await testWhereToBuy('trend-789', 'US');
  if (result3) {
    console.log('\n📋 Result:');
    console.log(JSON.stringify(result3, null, 2));
  }
  
  console.log('\n');
  
  // Test 4: Invalid trend ID
  console.log('='.repeat(60));
  console.log('Test 4: Invalid Trend ID');
  console.log('='.repeat(60));
  const result4 = await testWhereToBuy('invalid-id', 'IN');
  if (result4) {
    console.log('\n📋 Result:');
    console.log(JSON.stringify(result4, null, 2));
  } else {
    console.log('❌ Expected error: Trend not found');
  }
  
  console.log('\n🎉 All tests completed!');
}

// Run tests if this file is executed directly
if (typeof window === 'undefined') {
  runTests().catch(console.error);
}

export { testWhereToBuy, generateMockPurchaseLinks, getRetailerBaseUrl }; 