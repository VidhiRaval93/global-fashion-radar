// File: utils/ingestTrend.ts
// Wrapper for Supabase ingest-trend-from-metadata function

import { TrendMetadata } from "@/types/TrendMetadata";

export async function ingestTrend(data: TrendMetadata) {
  const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtzbmV0bW9teXZieWRlb3p1Y3FxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTQ0MTk5MDcsImV4cCI6MjA2OTk5NTkwN30.KPNFlxP9IzOXgrn3aqHEPQU1bDuuE0xUCeZ09TRWHT8';
  
  const res = await fetch("https://ksnetmomyvbydeozucqq.supabase.co/functions/v1/ingest-trend-from-metadata", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`
    },
    body: JSON.stringify(data)
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Failed to ingest: ${res.status} - ${err}`);
  }

  return res.json();
} 