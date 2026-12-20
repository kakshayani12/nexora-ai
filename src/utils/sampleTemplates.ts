export interface TestFileTemplate {
  id: string;
  name: string;
  fileName: string;
  description: string;
  csv: string;
}

export const TEST_FILE_TEMPLATES: TestFileTemplate[] = [
  {
    id: 'test-sales',
    name: 'Retail Sales (CSV)',
    fileName: 'retail_sales_2026.csv',
    description: 'Orders across regions, categories, revenue, cost, and profit.',
    csv: [
      'Order_ID,Order_Date,Region,Category,Product,Quantity,Revenue,Cost,Profit',
      'ORD-1001,2026-01-12,North,Electronics,Laptop Pro 14,4,5200,3640,1560',
      'ORD-1002,2026-01-18,West,Office,Ergonomic Chair,10,3500,2100,1400',
      'ORD-1003,2026-02-05,South,Accessories,USB-C Dock,25,2250,1125,1125',
      'ORD-1004,2026-02-19,East,Electronics,4K Monitor 27,8,3840,2688,1152',
      'ORD-1005,2026-03-08,North,Office,Standing Desk,6,4200,2730,1470',
      'ORD-1006,2026-03-21,west,Electronics,Laptop Pro 14,5,6500,4550,1950',
      'ORD-1007,2026-04-04,South,Office,Ergonomic Chair,12,4200,2520,1680',
      'ORD-1008,2026-04-17,East,Accessories,Wireless Headset,30,3600,1800,1800',
      'ORD-1009,2026-05-09,North,Electronics,4K Monitor 27,10,4800,3360,1440',
      'ORD-1010,2026-05-25,West,Accessories,USB-C Dock,40,3600,1800,1800',
      'ORD-1011,2026-06-11,South,Electronics,Laptop Pro 14,7,9100,6370,2730',
      'ORD-1012,2026-06-22,East,Office,Standing Desk,8,5600,3640,1960',
      'ORD-1013,2026-07-07,North,Accessories,Wireless Headset,28,3360,1680,1680',
      'ORD-1014,2026-07-19,West,Office,Ergonomic Chair,15,5250,3150,2100',
      'ORD-1015,2026-08-03,South,Electronics,4K Monitor 27,12,5760,4032,1728',
      'ORD-1016,2026-08-21,East,Electronics,Laptop Pro 14,6,7800,5460,2340',
      'ORD-1017,2026-09-10,North,Office,Standing Desk,9,6300,4095,2205',
      'ORD-1018,2026-09-24,West,Accessories,USB-C Dock,35,3150,1575,1575',
      'ORD-1019,2026-10-12,South,Office,Ergonomic Chair,14,4900,2940,1960',
      'ORD-1020,2026-10-28,East,Electronics,Laptop Pro 14,9,11700,8190,3510',
      'ORD-1021,2026-11-09,North,Electronics,4K Monitor 27,11,5280,3696,1584',
      'ORD-1022,2026-11-22,West,Accessories,Wireless Headset,45,5400,2700,2700',
      'ORD-1023,2026-12-04,South,Office,Standing Desk,7,4900,3185,1715',
      'ORD-1024,2026-12-15,East,Accessories,USB-C Dock,38,3420,1710,1710',
    ].join('\n'),
  },
  {
    id: 'test-marketing',
    name: 'Marketing Campaigns (CSV)',
    fileName: 'marketing_performance_2026.csv',
    description: 'Channels, ad spend, impressions, clicks, conversions, and revenue.',
    csv: [
      'Campaign_Date,Channel,Campaign,Spend,Impressions,Clicks,Conversions,Revenue',
      '2026-01-01,Paid Search,Brand Core,4200,84000,4200,210,16800',
      '2026-01-01,Social Ads,Winter Promo,6800,190000,3800,114,9120',
      '2026-02-01,Email,Renewal Series,1200,42000,3360,268,24120',
      '2026-02-01,Paid Search,Non-Brand Solutions,7400,120000,3600,144,12960',
      '2026-03-01,Partner,Affiliate Q1,3100,64000,2560,154,15400',
      '2026-03-01,Social Ads,Product Launch,8200,240000,4800,168,15120',
      '2026-04-01,Email,Feature Spotlight,1350,48000,3840,295,26550',
      '2026-04-01,Paid Search,Brand Core,4400,90000,4500,234,18720',
      '2026-05-01,Partner,Co-Webinar,2900,52000,2080,140,14000',
      '2026-05-01,Social Ads,Retargeting,5600,155000,4030,192,17280',
      '2026-06-01,Paid Search,Non-Brand Solutions,7900,132000,3960,162,14580',
      '2026-06-01,Email,Mid-Year Review,1400,51000,4080,312,28080',
    ].join('\n'),
  },
  {
    id: 'test-inventory',
    name: 'Warehouse Inventory (CSV)',
    fileName: 'inventory_stock_2026.csv',
    description: 'SKUs, warehouses, on-hand stock, reorder point, and unit costs.',
    csv: [
      'SKU,Product_Name,Warehouse,Category,Quantity_On_Hand,Reorder_Point,Unit_Cost,Stock_Value,Lead_Time_Days',
      'SKU-201,Laptop Pro 14,Chicago Hub,Electronics,48,60,910,43680,14',
      'SKU-202,4K Monitor 27,Chicago Hub,Electronics,112,50,336,37632,10',
      'SKU-203,Ergonomic Chair,Dallas Annex,Furniture,84,40,210,17640,12',
      'SKU-204,Standing Desk,Dallas Annex,Furniture,22,35,341,7502,18',
      'SKU-205,USB-C Dock,Rotterdam Depot,Accessories,240,80,45,10800,7',
      'SKU-206,Wireless Headset,Rotterdam Depot,Accessories,38,75,56,2128,9',
      'SKU-207,Mechanical Keyboard,Chicago Hub,Accessories,156,60,64,9984,8',
      'SKU-208,Conference Cam,Dallas Annex,Electronics,19,30,185,3515,15',
      'SKU-209,Mesh Desk Lamp,Rotterdam Depot,Furniture,94,40,38,3572,11',
      'SKU-210,Thunderbolt Cable,Chicago Hub,Accessories,410,120,18,7380,5',
    ].join('\n'),
  },
];
