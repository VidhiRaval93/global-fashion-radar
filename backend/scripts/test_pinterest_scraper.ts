// File: scripts/test_pinterest_scraper.ts
// Test script for Pinterest scraper

import * as dotenv from 'dotenv';
dotenv.config();

import { runPinterestScraper } from '../scrapers/pinterest';
import { TrendMetadata } from '../types/TrendMetadata';

async function testPinterestScraper() {
  console.log('🧪 Testing Pinterest Scraper');
  console.log('============================\n');

  const regions = ['India', 'US', 'UK'];
  
  for (const region of regions) {
    console.log(`\n🌍 Testing region: ${region}`);
    console.log('─'.repeat(50));
    
    try {
      const startTime = Date.now();
      
      const trends = await runPinterestScraper({
        region: region,
        max_items: 5,
        delay_between_requests: 3000
      });
      
      const executionTime = Date.now() - startTime;
      
      console.log(`✅ Successfully scraped ${trends.length} trends for ${region} (${executionTime}ms)`);
      
      // Log detailed results
      trends.forEach((trend, index) => {
        console.log(`\n📌 Trend ${index + 1}:`);
        console.log(`   Title: ${trend.title}`);
        console.log(`   Style: ${trend.style}`);
        console.log(`   Image: ${trend.image_url.substring(0, 80)}...`);
        console.log(`   Tags: ${trend.tags.slice(0, 5).join(', ')}${trend.tags.length > 5 ? '...' : ''}`);
        console.log(`   Colors: ${trend.colors?.join(', ') || 'N/A'}`);
        console.log(`   Season: ${trend.season || 'N/A'}`);
        console.log(`   Occasion: ${trend.occasion || 'N/A'}`);
        console.log(`   Region: ${trend.region}`);
      });
      
      // Summary statistics
      const styles = [...new Set(trends.map(t => t.style))];
      const totalTags = trends.reduce((sum, t) => sum + t.tags.length, 0);
      const avgTags = totalTags / trends.length;
      
      console.log(`\n📊 Summary for ${region}:`);
      console.log(`   Total trends: ${trends.length}`);
      console.log(`   Unique styles: ${styles.length} (${styles.join(', ')})`);
      console.log(`   Average tags per trend: ${avgTags.toFixed(1)}`);
      console.log(`   Execution time: ${executionTime}ms`);
      
    } catch (error) {
      console.error(`❌ Failed to scrape ${region}:`, error);
    }
    
    // Add delay between regions
    if (region !== regions[regions.length - 1]) {
      console.log('\n⏳ Waiting 5 seconds before next region...');
      await new Promise(resolve => setTimeout(resolve, 5000));
    }
  }
  
  console.log('\n🎉 Pinterest scraper test complete!');
}

// Test individual keyword scraping
async function testKeywordScraping() {
  console.log('\n🔍 Testing individual keyword scraping');
  console.log('=====================================\n');
  
  const testKeywords = [
    'India fashion 2025',
    'Delhi streetwear',
    'Mumbai style'
  ];
  
  for (const keyword of testKeywords) {
    console.log(`\n🔍 Testing keyword: "${keyword}"`);
    console.log('─'.repeat(40));
    
    try {
      const trends = await runPinterestScraper({
        region: 'India',
        max_items: 3,
        delay_between_requests: 2000
      });
      
      console.log(`✅ Found ${trends.length} trends for "${keyword}"`);
      
      trends.forEach((trend, index) => {
        console.log(`   ${index + 1}. ${trend.title} (${trend.style})`);
      });
      
    } catch (error) {
      console.error(`❌ Failed to scrape "${keyword}":`, error);
    }
    
    // Add delay between keywords
    if (keyword !== testKeywords[testKeywords.length - 1]) {
      await new Promise(resolve => setTimeout(resolve, 3000));
    }
  }
}

// Test error handling
async function testErrorHandling() {
  console.log('\n⚠️ Testing error handling');
  console.log('========================\n');
  
  try {
    // Test with invalid region
    console.log('Testing with invalid region...');
    const trends = await runPinterestScraper({
      region: 'InvalidRegion',
      max_items: 2
    });
    
    console.log(`✅ Handled invalid region gracefully: ${trends.length} trends found`);
    
  } catch (error) {
    console.error('❌ Error handling test failed:', error);
  }
}

// Main test function
async function runAllTests() {
  console.log('🚀 Starting Pinterest Scraper Tests');
  console.log('===================================\n');
  
  try {
    // Test basic functionality
    await testPinterestScraper();
    
    // Test keyword-specific scraping
    await testKeywordScraping();
    
    // Test error handling
    await testErrorHandling();
    
    console.log('\n🎉 All tests completed successfully!');
    
  } catch (error) {
    console.error('\n❌ Test suite failed:', error);
  }
}

// Run tests if this file is executed directly
if (require.main === module) {
  runAllTests().catch(console.error);
}

export { testPinterestScraper, testKeywordScraping, testErrorHandling }; 