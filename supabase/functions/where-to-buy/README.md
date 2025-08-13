# 🛍️ Where-to-Buy Edge Function

## Overview

The `where-to-buy` Edge Function is a Supabase serverless function that finds purchase links for aggregated fashion trends. It intelligently matches trends to region-appropriate retailers and caches results for performance.

## 🚀 Functionality

### Input
```json
{
  "aggregated_id": "string",
  "region": "IN" | "US" | "UK",
  "budget": "number (optional)"
}
```

### Output
```json
{
  "success": true,
  "links": [
    {
      "label": "Shop at Myntra",
      "url": "https://www.myntra.com/search?q=Sustainable%20Fashion",
      "source": "Myntra"
    }
  ],
  "status": "Generated new purchase links",
  "cached": false
}
```

## 🔄 Process Flow

1. **Load Trend**: Fetch aggregated trend by ID from `aggregated_trends` table
2. **Check Cache**: Look for existing links in `aggregated_links` table
3. **Generate Links**: If no cache, call `findPurchaseLinks()` with region-specific retailers
4. **Store Results**: Upsert new links into `aggregated_links` table
5. **Return Response**: Provide links list with status and caching info

## 🏪 Region-Specific Retailers

### India (IN)
- **Fashion**: Myntra, Ajio, Nykaa Fashion, Flipkart Fashion
- **Sustainable**: Doodlage, B Label, No Nasties, Upcycle
- **Streetwear**: HRX, Roadster, Puma, Adidas
- **Luxury**: Tata Cliq Luxury, Reliance Brands, Luxury Lane

### United States (US)
- **Fashion**: Nordstrom, Macy's, Bloomingdale's, Saks Fifth Avenue
- **Sustainable**: Reformation, Everlane, Patagonia, Stella McCartney
- **Streetwear**: Urban Outfitters, Zara, H&M, Nike
- **Luxury**: Net-a-Porter, Farfetch, Bergdorf Goodman, Barneys

### United Kingdom (UK)
- **Fashion**: ASOS, Topshop, River Island, New Look
- **Sustainable**: People Tree, Thought, Finisterre, Mud Jeans
- **Streetwear**: JD Sports, Footasylum, Size?, Office
- **Luxury**: Selfridges, Harrods, Liberty London, Matches Fashion

## 🎯 Style Detection

The function automatically detects trend styles from:
- **Style field**: Direct style classification
- **Tags**: Style-related keywords in tags
- **Fallback**: Defaults to "fashion" category

## 🔧 Technical Details

### Database Tables
- **`aggregated_trends`**: Source trend data (RLS-protected read)
- **`aggregated_links`**: Cached purchase links (service role insert)

### Environment Variables
- `SUPABASE_URL`: Your Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY`: Service role key for database writes

### CORS Support
- Handles preflight OPTIONS requests
- Allows all origins (`*`)
- Supports POST method only

## 🚀 Deployment

1. **Deploy to Supabase**:
   ```bash
   supabase functions deploy where-to-buy
   ```

2. **Set Environment Variables**:
   ```bash
   supabase secrets set SUPABASE_URL=your_project_url
   supabase secrets set SUPABASE_SERVICE_ROLE_KEY=your_service_key
   ```

## 📝 Usage Examples

### cURL Request
```bash
curl -X POST https://your-project.supabase.co/functions/v1/where-to-buy \
  -H "Content-Type: application/json" \
  -d '{
    "aggregated_id": "trend-123",
    "region": "IN"
  }'
```

### JavaScript/TypeScript
```typescript
const response = await fetch('https://your-project.supabase.co/functions/v1/where-to-buy', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    aggregated_id: 'trend-123',
    region: 'IN'
  })
});

const result = await response.json();
console.log(result.links);
```

## 🔮 Future Enhancements

### TODO: Comet Agent Integration
- Replace mock `findPurchaseLinks()` with real Comet agent
- Intelligent product discovery based on trend analysis
- Budget-aware product recommendations
- Real-time inventory checking

### Additional Features
- Price range filtering
- Brand preference learning
- Seasonal trend adjustments
- User preference personalization

## 🛡️ Security

- **RLS Policies**: Read access protected by existing policies
- **Service Role**: Database writes use service role key
- **Input Validation**: Comprehensive request validation
- **Error Handling**: No sensitive data in error responses

## 📊 Performance

- **Caching**: Results cached in `aggregated_links` table
- **Fast Response**: Cached results return immediately
- **Efficient Queries**: Single table reads for trend data
- **Upsert Logic**: Prevents duplicate link entries

## 🐛 Error Handling

- **Missing Fields**: 400 Bad Request for invalid input
- **Trend Not Found**: Clear error message for missing trends
- **Database Errors**: Graceful fallback with error logging
- **Network Issues**: Comprehensive error responses

## 📈 Monitoring

- **Console Logging**: Detailed execution logging
- **Error Tracking**: Comprehensive error logging
- **Performance Metrics**: Execution time tracking
- **Cache Hit Rates**: Cached vs. generated response tracking 