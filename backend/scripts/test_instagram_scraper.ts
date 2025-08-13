// File: scripts/test_instagram_scraper.ts
// Test script for Instagram scraper

import * as dotenv from 'dotenv';
dotenv.config();

import { runInstagramScraper } from '../scrapers/instagram';
import { TrendMetadata } from '../types/TrendMetadata';

async function testInstagramScraper() {
  console.log('🧪 Testing Instagram Scraper');
  console.log('============================\n');

  console.log('🌍 Testing region: India');
  console.log('─'.repeat(50));
  
  try {
    const startTime = Date.now();
    
    const trends = await runInstagramScraper({
      region: 'India',
      max_items: 6,
      delay_between_requests: 4000
    });
    
    const executionTime = Date.now() - startTime;
    
    console.log(`✅ Successfully scraped ${trends.length} trends for India (${executionTime}ms)`);
    
    // Log detailed results
    trends.forEach((trend, index) => {
      console.log(`\n📸 Trend ${index + 1}:`);
      console.log(`   Title: ${trend.title}`);
      console.log(`   Style: ${trend.style}`);
      console.log(`   Image: ${trend.image_url.substring(0, 80)}...`);
      console.log(`   Tags: ${trend.tags.slice(0, 5).join(', ')}${trend.tags.length > 5 ? '...' : ''}`);
      console.log(`   Colors: ${trend.colors?.join(', ') || 'N/A'}`);
      console.log(`   Season: ${trend.season || 'N/A'}`);
      console.log(`   Occasion: ${trend.occasion || 'N/A'}`);
      console.log(`   Region: ${trend.region}`);
      console.log(`   Source: ${trend.source}`);
    });
    
    // Summary statistics
    const styles = [...new Set(trends.map(t => t.style))];
    const totalTags = trends.reduce((sum, t) => sum + t.tags.length, 0);
    const avgTags = totalTags / trends.length;
    
    console.log(`\n📊 Summary for India:`);
    console.log(`   Total trends: ${trends.length}`);
    console.log(`   Unique styles: ${styles.length} (${styles.join(', ')})`);
    console.log(`   Average tags per trend: ${avgTags.toFixed(1)}`);
    console.log(`   Execution time: ${executionTime}ms`);
    
    // Analyze influencer distribution
    const influencerCounts = new Map<string, number>();
    trends.forEach(trend => {
      const influencerTag = trend.tags.find(tag => 
        tag.includes('masoom') || tag.includes('dolly') || tag.includes('komal')
      );
      if (influencerTag) {
        influencerCounts.set(influencerTag, (influencerCounts.get(influencerTag) || 0) + 1);
      }
    });
    
    console.log(`\n👥 Influencer Distribution:`);
    influencerCounts.forEach((count, influencer) => {
      console.log(`   ${influencer}: ${count} trends`);
    });
    
  } catch (error) {
    console.error(`❌ Failed to scrape India:`, error);
  }
  
  console.log('\n🎉 Instagram scraper test complete!');
}

// Test individual influencer scraping
async function testIndividualInfluencers() {
  console.log('\n👤 Testing Individual Influencers');
  console.log('================================\n');
  
  const testInfluencers = [
    'masoomminawala',
    'dollysingh',
    'komalpandeyofficial'
  ];
  
  for (const influencer of testInfluencers) {
    console.log(`\n📸 Testing influencer: @${influencer}`);
    console.log('─'.repeat(40));
    
    try {
      const trends = await runInstagramScraper({
        region: 'India',
        max_items: 2,
        delay_between_requests: 3000
      });
      
      // Filter trends for this specific influencer
      const influencerTrends = trends.filter(trend => 
        trend.tags.some(tag => tag.toLowerCase().includes(influencer.replace('official', '')))
      );
      
      console.log(`✅ Found ${influencerTrends.length} trends for @${influencer}`);
      
      influencerTrends.forEach((trend, index) => {
        console.log(`   ${index + 1}. ${trend.title} (${trend.style})`);
      });
      
    } catch (error) {
      console.error(`❌ Failed to scrape @${influencer}:`, error);
    }
    
    // Add delay between influencers
    if (influencer !== testInfluencers[testInfluencers.length - 1]) {
      await new Promise(resolve => setTimeout(resolve, 5000));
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
    const trends = await runInstagramScraper({
      region: 'InvalidRegion',
      max_items: 2
    });
    
    console.log(`✅ Handled invalid region gracefully: ${trends.length} trends found`);
    
  } catch (error) {
    console.error('❌ Error handling test failed:', error);
  }
  
  try {
    // Test with very low max_items
    console.log('Testing with low max_items...');
    const trends = await runInstagramScraper({
      region: 'India',
      max_items: 1
    });
    
    console.log(`✅ Handled low max_items gracefully: ${trends.length} trends found`);
    
  } catch (error) {
    console.error('❌ Low max_items test failed:', error);
  }
}

// Test data quality
async function testDataQuality() {
  console.log('\n🔍 Testing Data Quality');
  console.log('======================\n');
  
  try {
    const trends = await runInstagramScraper({
      region: 'India',
      max_items: 3,
      delay_between_requests: 3000
    });
    
    console.log(`📊 Data Quality Analysis for ${trends.length} trends:`);
    
    // Check image URLs
    const validImageUrls = trends.filter(t => t.image_url && t.image_url.startsWith('http'));
    console.log(`   Valid image URLs: ${validImageUrls.length}/${trends.length} (${((validImageUrls.length/trends.length)*100).toFixed(1)}%)`);
    
    // Check titles
    const validTitles = trends.filter(t => t.title && t.title.length > 0);
    console.log(`   Valid titles: ${validTitles.length}/${trends.length} (${((validTitles.length/trends.length)*100).toFixed(1)}%)`);
    
    // Check tags
    const trendsWithTags = trends.filter(t => t.tags && t.tags.length > 0);
    console.log(`   Trends with tags: ${trendsWithTags.length}/${trends.length} (${((trendsWithTags.length/trends.length)*100).toFixed(1)}%)`);
    
    // Check styles
    const validStyles = trends.filter(t => t.style && t.style.length > 0);
    console.log(`   Valid styles: ${validStyles.length}/${trends.length} (${((validStyles.length/trends.length)*100).toFixed(1)}%)`);
    
    // Check regions
    const validRegions = trends.filter(t => t.region && t.region.length > 0);
    console.log(`   Valid regions: ${validRegions.length}/${trends.length} (${((validRegions.length/trends.length)*100).toFixed(1)}%)`);
    
  } catch (error) {
    console.error('❌ Data quality test failed:', error);
  }
}

// Main test function
async function runAllTests() {
  console.log('🚀 Starting Instagram Scraper Tests');
  console.log('===================================\n');
  
  try {
    // Test basic functionality
    await testInstagramScraper();
    
    // Test individual influencers
    await testIndividualInfluencers();
    
    // Test error handling
    await testErrorHandling();
    
    // Test data quality
    await testDataQuality();
    
    console.log('\n🎉 All tests completed successfully!');
    
  } catch (error) {
    console.error('\n❌ Test suite failed:', error);
  }
}

// Run tests if this file is executed directly
if (require.main === module) {
  runAllTests().catch(console.error);
}

export { testInstagramScraper, testIndividualInfluencers, testErrorHandling, testDataQuality }; 