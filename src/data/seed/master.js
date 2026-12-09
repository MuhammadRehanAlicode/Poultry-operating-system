// Fictional master data for the demonstration.
export const farms = [
  ['farm1', 'GVF', 'Green Valley Broiler Farm', 'Raiwind Road, Lahore', 'Broiler', 'emp1', 30000],
  ['farm2', 'ANL', 'Al-Noor Layer Farm', 'Samundri Road, Faisalabad', 'Layer', 'emp2', 18000],
  ['farm3', 'MBH', 'Margalla Breeder & Hatchery', 'Talagang Road, Chakwal', 'Breeder & Hatchery', 'emp3', 9000],
].map(([id, code, name, location, type, managerId, capacity]) => ({ id, code, name, location, type, managerId, capacity, status: 'Operational' }));

export const sheds = [
  ['sh1', 'farm1', 'A1', 'Broiler House 1', 10000, 300, 40, 'Tunnel ventilation'],
  ['sh2', 'farm1', 'A2', 'Broiler House 2', 10000, 300, 40, 'Tunnel ventilation'],
  ['sh3', 'farm1', 'A3', 'Broiler House 3', 10000, 300, 40, 'Evaporative cooling'],
  ['sh4', 'farm2', 'B1', 'Layer House 1', 6000, 250, 36, 'Evaporative cooling'],
  ['sh5', 'farm2', 'B2', 'Layer House 2', 6000, 250, 36, 'Evaporative cooling'],
  ['sh6', 'farm2', 'B3', 'Layer House 3', 6000, 250, 36, 'Natural ventilation'],
  ['sh7', 'farm3', 'C1', 'Breeder House 1', 4500, 280, 42, 'Tunnel ventilation'],
  ['sh8', 'farm3', 'C2', 'Breeder House 2', 4500, 280, 42, 'Tunnel ventilation'],
].map(([id, farmId, code, name, capacity, length, width, ventilation]) => ({
  id, farmId, code, name, capacity, length, width, ventilation, status: 'Active',
  equipment: farmId === 'farm2' ? 'Battery cages, nipple drinkers, egg belts' : 'Pan feeders, nipple drinkers, exhaust fans',
}));

export const warehouses = [
  { id: 'wh1', name: 'Central Store, Raiwind', farmId: 'farm1' },
  { id: 'wh2', name: 'Layer Farm Store, Faisalabad', farmId: 'farm2' },
  { id: 'wh3', name: 'Chakwal Store', farmId: 'farm3' },
];

export const suppliers = [
  ['sup1', 'Punjab Feed Mills', 'Feed', '0300-4512876', 'Multan Road, Lahore', 0],
  ['sup2', 'Hi-Grow Nutrition', 'Feed', '0321-6678120', 'Sargodha Road, Faisalabad', 0],
  ['sup3', 'Sadiq Chicks & Pullets', 'Chicks', '0333-5123409', 'Adyala Road, Rawalpindi', 0],
  ['sup4', 'Ravi Animal Health', 'Vaccines & medicines', '0302-8456631', 'Ferozepur Road, Lahore', 85000],
  ['sup5', 'National Pack Industries', 'Packaging', '0345-2290117', 'Small Industrial Estate, Gujranwala', 0],
  ['sup6', 'Chaudhry Agri Equipment', 'Equipment', '0308-7001945', 'GT Road, Gujrat', 40000],
].map(([id, name, category, phone, address, openingBalance]) => ({ id, name, category, phone, address, openingBalance }));

export const customers = [
  ['cus1', 'Al-Madina Egg Traders', 'Egg wholesaler', '0300-9812345', 'Sabzi Mandi, Faisalabad', 120000],
  ['cus2', 'Rehman Brothers', 'Egg wholesaler', '0321-4400912', 'Akbari Mandi, Lahore', 0],
  ['cus3', 'Bismillah Poultry Traders', 'Live bird trader', '0333-6120078', 'Tollinton Market, Lahore', 0],
  ['cus4', 'Khyber Meat Processors', 'Processor', '0345-9017766', 'Industrial Area, Islamabad', 0],
  ['cus5', 'Sargodha Broiler Growers', 'Chick buyer', '0302-5567801', 'Bhalwal Road, Sargodha', 250000],
  ['cus6', 'Imran Farm Supplies', 'Retailer', '0308-3345210', 'Main Bazaar, Chakwal', 0],
].map(([id, name, category, phone, address, openingBalance]) => ({ id, name, category, phone, address, openingBalance }));

// id, sku, name, category, unit, cost, price, reorder, warehouse, supplier, expiry offset (days)
export const items = [
  ['itm_bst', 'FD-0001', 'Broiler Starter Crumbs', 'Feed', 'kg', 150, 158, 3000, 'wh1', 'sup1', 90],
  ['itm_bgr', 'FD-0002', 'Broiler Grower Pellets', 'Feed', 'kg', 142, 150, 4000, 'wh1', 'sup1', 90],
  ['itm_bfn', 'FD-0003', 'Broiler Finisher Pellets', 'Feed', 'kg', 138, 146, 3000, 'wh1', 'sup1', 90],
  ['itm_lay', 'FD-0004', 'Layer Mash 17% CP', 'Feed', 'kg', 118, 126, 5000, 'wh2', 'sup2', 60],
  ['itm_brd', 'FD-0005', 'Breeder Ration', 'Feed', 'kg', 126, 134, 3000, 'wh3', 'sup2', 60],
  ['itm_ndib', 'VC-0001', 'ND + IB Live Vaccine', 'Vaccines', 'dose', 2.5, 0, 5000, 'wh1', 'sup4', 210],
  ['itm_ibd', 'VC-0002', 'Gumboro (IBD) Vaccine', 'Vaccines', 'dose', 3, 0, 5000, 'wh1', 'sup4', 160],
  ['itm_las', 'VC-0003', 'ND Lasota Vaccine', 'Vaccines', 'dose', 1.8, 0, 8000, 'wh2', 'sup4', 32],
  ['itm_ai', 'VC-0004', 'AI H9 Inactivated Vaccine', 'Vaccines', 'dose', 11, 0, 4000, 'wh2', 'sup4', 240],
  ['itm_amox', 'MD-0001', 'Amoxicillin 20% (100 g pack)', 'Medicines', 'pack', 640, 0, 20, 'wh1', 'sup4', 300],
  ['itm_tylo', 'MD-0002', 'Tylosin Tartrate (100 g pack)', 'Medicines', 'pack', 1250, 0, 15, 'wh1', 'sup4', 24],
  ['itm_vit', 'SP-0001', 'Vitamin AD3E Liquid', 'Supplements', 'litre', 2400, 0, 12, 'wh1', 'sup4', 200],
  ['itm_tox', 'SP-0002', 'Toxin Binder', 'Supplements', 'kg', 480, 0, 100, 'wh2', 'sup4', 280],
  ['itm_nip', 'EQ-0001', 'Nipple Drinker', 'Equipment', 'pcs', 230, 0, 60, 'wh1', 'sup6', null],
  ['itm_spr', 'TL-0001', 'Knapsack Spray Pump', 'Tools', 'pcs', 5200, 0, 2, 'wh1', 'sup6', null],
  ['itm_tray', 'PK-0001', 'Egg Tray (30 eggs)', 'Packaging', 'pcs', 18, 0, 3000, 'wh2', 'sup5', null],
  ['itm_box', 'PK-0002', 'Chick Delivery Box', 'Packaging', 'pcs', 95, 0, 300, 'wh3', 'sup5', null],
  ['itm_dis', 'CL-0001', 'Farm Disinfectant', 'Cleaning supplies', 'litre', 920, 0, 40, 'wh1', 'sup4', 365],
  ['itm_lime', 'CL-0002', 'Lime Powder', 'Cleaning supplies', 'kg', 42, 0, 200, 'wh1', 'sup6', null],
  ['egg_small', 'EG-0001', 'Eggs: Small', 'Eggs', 'egg', 0, 25, 0, 'wh2', null, null],
  ['egg_medium', 'EG-0002', 'Eggs: Medium', 'Eggs', 'egg', 0, 28, 0, 'wh2', null, null],
  ['egg_large', 'EG-0003', 'Eggs: Large', 'Eggs', 'egg', 0, 30, 0, 'wh2', null, null],
  ['egg_xl', 'EG-0004', 'Eggs: Extra large', 'Eggs', 'egg', 0, 33, 0, 'wh2', null, null],
  ['egg_hatching', 'EG-0005', 'Hatching Eggs', 'Eggs', 'egg', 0, 55, 0, 'wh3', null, null],
  ['egg_table', 'EG-0006', 'Breeder Table Eggs', 'Eggs', 'egg', 0, 24, 0, 'wh3', null, null],
  ['itm_chicks', 'CH-0001', 'Day-old Broiler Chicks', 'Chicks', 'chick', 0, 132, 0, 'wh3', null, null],
  ['itm_litter', 'FP-0001', 'Poultry Litter (bagged)', 'Farm products', 'pcs', 0, 180, 0, 'wh1', null, null],
];

export const employees = [
  ['emp1', 'Muhammad Asif', 'Farm Operations', 'Farm Manager', 'farm1', 135000],
  ['emp2', 'Hafiz Usman Ghani', 'Farm Operations', 'Farm Manager', 'farm2', 128000],
  ['emp3', 'Tariq Mehmood', 'Farm Operations', 'Farm Manager', 'farm3', 130000],
  ['emp4', 'Dr. Ayesha Siddiqui', 'Veterinary', 'Veterinarian', 'farm1', 160000],
  ['emp5', 'Bilal Ahmed', 'Accounts', 'Accountant', 'farm1', 95000],
  ['emp6', 'Sana Iqbal', 'Stores', 'Inventory Manager', 'farm1', 78000],
  ['emp7', 'Ghulam Rasool', 'Farm Operations', 'Shed Supervisor', 'farm2', 58000],
  ['emp8', 'Zeeshan Ali', 'Farm Operations', 'Farm Worker', 'farm1', 42000],
  ['emp9', 'Nadeem Akhtar', 'Farm Operations', 'Farm Worker', 'farm2', 41000],
  ['emp10', 'Rizwan Haider', 'Hatchery', 'Hatchery Operator', 'farm3', 62000],
];

export const programs = [
  { id: 'prg1', name: 'Broiler standard programme', type: 'Broiler', steps: [
    { day: 5, vaccine: 'ND + IB', itemId: 'itm_ndib', method: 'Eye drop' },
    { day: 14, vaccine: 'Gumboro (IBD)', itemId: 'itm_ibd', method: 'Drinking water' },
    { day: 24, vaccine: 'ND Lasota booster', itemId: 'itm_las', method: 'Drinking water' },
  ] },
  { id: 'prg2', name: 'Layer production programme', type: 'Layer', steps: [150, 180, 210, 240, 270, 300, 330, 360, 390, 420, 450, 480].map((day, i) => (
    i % 4 === 1 ? { day, vaccine: 'AI H9', itemId: 'itm_ai', method: 'Injection' } : { day, vaccine: 'ND Lasota', itemId: 'itm_las', method: 'Drinking water' })) },
  { id: 'prg3', name: 'Breeder production programme', type: 'Breeder', steps: [220, 250, 275, 292, 320, 350, 380].map((day, i) => (
    i % 3 === 1 ? { day, vaccine: 'AI H9', itemId: 'itm_ai', method: 'Injection' } : { day, vaccine: 'ND Lasota', itemId: 'itm_las', method: 'Spray' })) },
];
