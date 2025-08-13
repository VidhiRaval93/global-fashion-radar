// File: scripts/run_all_scrapers.ts
// Goal: Run all scrapers, extract fashion trend metadata, and pipe results into Supabase via ingest function

import * as dotenv from 'dotenv';
dotenv.config();

import { runPinterestScraper } from "../scrapers/pinterest";
import { runInstagramScraper } from "../scrapers/instagram";
import { runBlogScraper } from "../scrapers/blogs";
import { ingestTrend } from "../utils/ingestTrend"; // This wraps the Supabase ingest-trend-from-metadata function
import { TrendMetadata } from "../types/TrendMetadata";

// Parse command line arguments
function parseArgs() {
  const args = process.argv.slice(2);
  const region = args.find(arg => arg.startsWith('--region='))?.split('=')[1] || 'IN';
  return { region };
}

async function orchestrateIngestion() {
  const { region } = parseArgs();
  
  console.log("⚙️ Starting fashion trend ingestion engine...");
  console.log(`🌍 Region: ${region}\n`);

  const allScrapers = [
    { name: "Pinterest", runner: runPinterestScraper },
    { name: "Instagram", runner: runInstagramScraper },
    { name: "Fashion Blogs", runner: runBlogScraper }
  ];

  let totalTrends = 0;
  let successfulIngestions = 0;
  let failedIngestions = 0;

  for (const { name, runner } of allScrapers) {
    console.log(`🚀 Running ${name} scraper for region ${region}...`);
    
    try {
      // Call the real scraper with region configuration
      const results: TrendMetadata[] = await runner({ region, max_items: 5 });
      
      console.log(`📊 ${name} found ${results.length} trends`);
      
      for (const trend of results) {
        try {
          // Log each trend before ingestion
          console.log(`📝 Ingesting trend:`);
          console.log(`   Source: ${trend.source}`);
          console.log(`   Region: ${trend.region || region}`);
          console.log(`   Title: ${trend.title || 'No title'}`);
          console.log(`   Style: ${trend.style}`);
          console.log(`   Image: ${trend.image_url.substring(0, 80)}${trend.image_url.length > 80 ? '...' : ''}`);
          console.log(`   Tags: ${trend.tags.slice(0, 5).join(', ')}${trend.tags.length > 5 ? '...' : ''}`);
          
          await ingestTrend(trend);
          console.log(`✅ Successfully ingested trend: ${trend.title || trend.style} (${trend.source})`);
          successfulIngestions++;
          
        } catch (err) {
          console.error(`❌ Failed to ingest trend: ${trend.title || trend.style} (${trend.source})`, err);
          failedIngestions++;
        }
        
        totalTrends++;
        console.log(''); // Add spacing between trends
      }
      
    } catch (err) {
      console.error(`❌ ${name} scraper failed:`, err);
    }
    
    console.log(''); // Add spacing between scrapers
  }

  console.log("🎉 Ingestion complete.");
  console.log(`📊 Summary:`);
  console.log(`   Total trends processed: ${totalTrends}`);
  console.log(`   Successful ingestions: ${successfulIngestions}`);
  console.log(`   Failed ingestions: ${failedIngestions}`);
  console.log(`   Success rate: ${totalTrends > 0 ? Math.round((successfulIngestions / totalTrends) * 100) : 0}%`);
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

orchestrateIngestion().catch((error) => {
  console.error('Orchestration failed:', error);
  process.exit(1);
}); 