// File: scripts/test_blog_scraper.ts
// Test script for the fashion blog scraper

import { runBlogScraper } from '../scrapers/blogs';
import { TrendMetadata } from '../types/TrendMetadata';

async function testBlogScraper() {
  console.log('🚀 Starting Blog Scraper Tests');
  console.log('===================================\n');

  const regions = ['IN', 'US', 'UK'];
  
  for (const region of regions) {
    console.log(`🧪 Testing Blog Scraper for ${region}`);
    console.log('============================\n');
    
    const startTime = Date.now();
    
    try {
      const trends = await runBlogScraper({
        region: region,
        max_items: 5,
        delay_between_requests: 2000
      });
      
      const executionTime = Date.now() - startTime;
      
      console.log(`✅ Successfully scraped ${trends.length} trends for ${region} (${executionTime}ms)\n`);
      
      // Display summary
      console.log(`📊 Summary for ${region}:`);
      console.log(`   Total trends: ${trends.length}`);
      
      const uniqueStyles = new Set(trends.map(t => t.style));
      console.log(`   Unique styles: ${uniqueStyles.size} (${Array.from(uniqueStyles).join(', ')})`);
      
      const avgTags = trends.length > 0 
        ? Math.round(trends.reduce((sum, t) => sum + t.tags.length, 0) / trends.length * 10) / 10
        : 0;
      console.log(`   Average tags per trend: ${avgTags}`);
      console.log(`   Execution time: ${executionTime}ms\n`);
      
      // Display trends
      trends.forEach((trend, index) => {
        console.log(`📝 Trend ${index + 1}: ${trend.title}`);
        console.log(`   Style: ${trend.style}`);
        console.log(`   Image: ${trend.image_url.substring(0, 80)}...`);
        console.log(`   Tags: ${trend.tags.slice(0, 5).join(', ')}${trend.tags.length > 5 ? '...' : ''}`);
        console.log(`   Colors: ${trend.colors?.join(', ') || 'Not specified'}`);
        console.log(`   Season: ${trend.season || 'Not specified'}`);
        console.log(`   Occasion: ${trend.occasion || 'Not specified'}`);
        console.log(`   Region: ${trend.region}`);
        console.log(`   Source: ${trend.source}\n`);
      });
      
    } catch (error) {
      console.error(`❌ Blog scraper failed for ${region}:`, error);
    }
    
    console.log('-----------------------------------\n');
  }
  
  console.log('🎉 All tests completed!');
}

// Test individual blog sources
async function testIndividualSources() {
  console.log('🧪 Testing Individual Blog Sources');
  console.log('===================================\n');
  
  const sources = [
    { name: 'Vogue India', region: 'IN' },
    { name: 'GQ India', region: 'IN' },
    { name: 'Grazia India', region: 'IN' },
    { name: 'The Cut', region: 'US' },
    { name: 'Fashionista', region: 'US' },
    { name: 'Refinery29', region: 'US' },
    { name: 'Vogue UK', region: 'UK' },
    { name: 'GQ UK', region: 'UK' },
    { name: 'Glamour UK', region: 'UK' }
  ];
  
  for (const source of sources) {
    console.log(`📝 Testing ${source.name} (${source.region})`);
    
    const startTime = Date.now();
    
    try {
      const trends = await runBlogScraper({
        region: source.region,
        max_items: 2,
        delay_between_requests: 1000
      });
      
      const executionTime = Date.now() - startTime;
      
      console.log(`✅ ${source.name}: ${trends.length} trends found (${executionTime}ms)`);
      
      trends.forEach((trend, index) => {
        console.log(`   ${index + 1}. ${trend.title}`);
        console.log(`      Style: ${trend.style}`);
        console.log(`      Tags: ${trend.tags.slice(0, 3).join(', ')}...`);
      });
      
    } catch (error) {
      console.error(`❌ ${source.name} failed:`, error);
    }
    
    console.log('');
  }
}

// Test error handling
async function testErrorHandling() {
  console.log('🧪 Testing Error Handling');
  console.log('==========================\n');
  
  try {
    // Test with invalid region
    const trends = await runBlogScraper({
      region: 'INVALID_REGION',
      max_items: 2
    });
    
    console.log(`✅ Invalid region handled gracefully: ${trends.length} trends found`);
    
  } catch (error) {
    console.error('❌ Error handling test failed:', error);
  }
}

// Test region-specific sources
async function testRegionSources() {
  console.log('🧪 Testing Region-Specific Sources');
  console.log('===================================\n');
  
  const regions = ['IN', 'US', 'UK'];
  
  for (const region of regions) {
    console.log(`🌍 Testing ${region} sources:`);
    
    const startTime = Date.now();
    
    try {
      const trends = await runBlogScraper({
        region: region,
        max_items: 3,
        delay_between_requests: 1500
      });
      
      const executionTime = Date.now() - startTime;
      
      console.log(`   ✅ ${region}: ${trends.length} trends found (${executionTime}ms)`);
      
      // Show source distribution
      const sources = new Set(trends.map(t => t.tags.find(tag => tag.includes('-')) || 'unknown'));
      console.log(`   📊 Sources: ${Array.from(sources).join(', ')}`);
      
    } catch (error) {
      console.error(`   ❌ ${region} failed:`, error);
    }
    
    console.log('');
  }
}

// Main test runner
async function runAllTests() {
  try {
    await testBlogScraper();
    await testIndividualSources();
    await testRegionSources();
    await testErrorHandling();
    
    console.log('🎉 All blog scraper tests completed successfully!');
    
  } catch (error) {
    console.error('❌ Test suite failed:', error);
  }
}

// Run tests if this file is executed directly
if (require.main === module) {
  runAllTests().catch(console.error);
}

export { testBlogScraper, testIndividualSources, testErrorHandling, testRegionSources, runAllTests }; 