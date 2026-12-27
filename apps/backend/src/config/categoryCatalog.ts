export type AttributeDataType = 'TEXT' | 'NUMBER' | 'BOOLEAN' | 'DATE' | 'SELECT';

export interface AttributeDefinition {
  key: string;
  name: string;
  dataType: AttributeDataType;
  description: string;
  unit?: string;
  allowedUnits?: string[];
  required: boolean;
  min?: number;
  max?: number;
  allowedValues?: string[];
  subcategoryKeys?: string[];
  placeholder?: string;
}

export interface ConditionFieldDefinition {
  key: string;
  name: string;
  dataType: Exclude<AttributeDataType, 'DATE'>;
  description: string;
  unit?: string;
  allowedValues?: string[];
  placeholder?: string;
  subcategoryKeys?: string[];
}

export interface SubcategoryDefinition {
  key: string;
  name: string;
  description: string;
  supportsExpiry?: boolean;
  requireExpiry?: boolean;
  supportsManufacturingDate?: boolean;
  supportsBatchNumber?: boolean;
}

export interface CategoryDefinition {
  key: string;
  name: string;
  description: string;
  supportsExpiry: boolean;
  requireExpiry: boolean;
  supportsManufacturingDate: boolean;
  supportsBatchNumber: boolean;
  supportsDynamicExpiryPricing: boolean;
  subcategories: SubcategoryDefinition[];
  attributes: AttributeDefinition[];
  conditionFields: ConditionFieldDefinition[];
}

const COMMON_STORAGE_CONDITIONS: ConditionFieldDefinition[] = [
  {
    key: 'storageTemperature',
    name: 'Storage Temperature',
    dataType: 'TEXT',
    description: 'Recommended ambient or controlled storage temperature range.',
    unit: '°C',
    placeholder: 'e.g., 2°C to 8°C or 20°C',
  },
  {
    key: 'humidity',
    name: 'Relative Humidity',
    dataType: 'TEXT',
    description: 'Target relative humidity during manufacturing and storage.',
    unit: '% RH',
    placeholder: 'e.g., 45% RH or < 60%',
  },
  {
    key: 'packagingConditions',
    name: 'Packaging Conditions',
    dataType: 'TEXT',
    description: 'Primary and secondary packaging method or atmosphere.',
    placeholder: 'e.g., Vacuum-sealed, Nitrogen-flushed, Moisture-barrier',
  },
  {
    key: 'handlingInstructions',
    name: 'Handling Instructions',
    dataType: 'TEXT',
    description: 'Standard handling, stacking, or transport precautions.',
    placeholder: 'e.g., Keep dry, Do not stack > 5 layers',
  },
  {
    key: 'manufacturingEnvironment',
    name: 'Manufacturing Environment',
    dataType: 'TEXT',
    description: 'Production facility environment classification.',
    placeholder: 'e.g., ISO Class 7 Cleanroom, Controlled Dry Facility',
  },
];

export const CATEGORY_CATALOG: CategoryDefinition[] = [
  {
    key: 'agriculture',
    name: 'Agriculture and Agricultural Products',
    description: 'Crops, grains, produce, seeds, and agricultural inputs.',
    supportsExpiry: true,
    requireExpiry: false,
    supportsManufacturingDate: true,
    supportsBatchNumber: true,
    supportsDynamicExpiryPricing: true,
    subcategories: [
      { key: 'grains', name: 'Grains', description: 'Rice, wheat, barley, corn, millet', supportsExpiry: true, requireExpiry: false },
      { key: 'cereals', name: 'Cereals', description: 'Oats, sorghum, quinoa, processed cereals', supportsExpiry: true, requireExpiry: false },
      { key: 'pulses', name: 'Pulses & Legumes', description: 'Lentils, chickpeas, beans, peas', supportsExpiry: true, requireExpiry: false },
      { key: 'fruits', name: 'Fresh Fruits', description: 'Orchard and tropical fresh produce', supportsExpiry: true, requireExpiry: true },
      { key: 'vegetables', name: 'Fresh Vegetables', description: 'Leafy, root, and bulb vegetables', supportsExpiry: true, requireExpiry: true },
      { key: 'spices', name: 'Spices & Herbs', description: 'Whole and ground spices, dried herbs', supportsExpiry: true, requireExpiry: false },
      { key: 'seeds', name: 'Agricultural Seeds', description: 'Certified planting seeds', supportsExpiry: true, requireExpiry: false },
      { key: 'fertilizers', name: 'Fertilizers', description: 'Organic and mineral soil nutrients', supportsExpiry: true, requireExpiry: false },
      { key: 'pesticides', name: 'Pesticides & Crop Protection', description: 'Herbicides, fungicides, insecticides', supportsExpiry: true, requireExpiry: true },
      { key: 'animal_feed', name: 'Animal Feed', description: 'Livestock and poultry feed', supportsExpiry: true, requireExpiry: true },
    ],
    attributes: [
      { key: 'variety', name: 'Variety / Cultivar', dataType: 'TEXT', description: 'Specific crop variety or grade (e.g. Basmati 1121)', required: false },
      { key: 'grade', name: 'Quality Grade', dataType: 'SELECT', description: 'Commercial grading classification', required: false, allowedValues: ['Grade A', 'Grade B', 'Premium', 'Standard', 'Organic Certified'] },
      { key: 'moistureContent', name: 'Moisture Content', dataType: 'NUMBER', description: 'Moisture percentage at packing', unit: '%', required: false, min: 0, max: 100 },
      { key: 'netWeight', name: 'Net Weight per Unit', dataType: 'NUMBER', description: 'Net weight per bag/package', unit: 'kg', allowedUnits: ['g', 'kg', 'ton'], required: false, min: 0 },
      { key: 'organicCertified', name: 'Organic Certified', dataType: 'BOOLEAN', description: 'Whether certified organic', required: false },
      { key: 'harvestDate', name: 'Harvest Date', dataType: 'DATE', description: 'Original harvest date', required: false },
      { key: 'npkRatio', name: 'NPK Ratio', dataType: 'TEXT', description: 'Nitrogen-Phosphorus-Potassium ratio', required: false, subcategoryKeys: ['fertilizers'] },
      { key: 'germinationRate', name: 'Germination Rate', dataType: 'NUMBER', description: 'Tested seed germination percentage', unit: '%', required: false, min: 0, max: 100, subcategoryKeys: ['seeds'] },
    ],
    conditionFields: COMMON_STORAGE_CONDITIONS,
  },
  {
    key: 'food_beverages',
    name: 'Food and Beverages',
    description: 'Processed, packaged, fresh, frozen foods and beverages.',
    supportsExpiry: true,
    requireExpiry: true,
    supportsManufacturingDate: true,
    supportsBatchNumber: true,
    supportsDynamicExpiryPricing: true,
    subcategories: [
      { key: 'dairy', name: 'Dairy Products', description: 'Milk, cheese, yogurt, butter' },
      { key: 'meat', name: 'Meat & Poultry', description: 'Chilled and processed meats' },
      { key: 'seafood', name: 'Seafood', description: 'Fresh, chilled, and cured seafood' },
      { key: 'frozen_food', name: 'Frozen Food', description: 'IQF vegetables, ready meals, ice cream' },
      { key: 'packaged_food', name: 'Packaged & Dry Food', description: 'Pasta, flour, canned and boxed foods' },
      { key: 'bakery', name: 'Bakery & Confectionery', description: 'Bread, pastries, biscuits, chocolates' },
      { key: 'beverages', name: 'Beverages', description: 'Juices, soft drinks, tea, coffee, bottled water' },
      { key: 'oils', name: 'Edible Oils & Fats', description: 'Cooking oils, ghee, olive oil' },
      { key: 'snacks', name: 'Snacks', description: 'Extruded snacks, chips, nuts' },
    ],
    attributes: [
      { key: 'ingredients', name: 'Ingredients', dataType: 'TEXT', description: 'Comma-separated list of ingredients', required: true },
      { key: 'nutritionalInfo', name: 'Nutritional Information', dataType: 'TEXT', description: 'Calories, protein, carbs, fat summary per 100g/serving', required: false },
      { key: 'allergens', name: 'Allergen Information', dataType: 'TEXT', description: 'Declared allergens (e.g., Nuts, Dairy, Gluten, Soy)', required: false },
      { key: 'packagingType', name: 'Packaging Type', dataType: 'TEXT', description: 'Container or wrapper material', required: false },
      { key: 'netWeight', name: 'Net Weight / Volume', dataType: 'NUMBER', description: 'Net content per pack', unit: 'g', allowedUnits: ['g', 'kg', 'ml', 'L'], required: false, min: 0 },
      { key: 'shelfLifeDays', name: 'Shelf Life', dataType: 'NUMBER', description: 'Expected shelf life under recommended storage', unit: 'days', required: false, min: 1 },
      { key: 'fssaiOrRegNo', name: 'Food Safety License / Reg No', dataType: 'TEXT', description: 'Regulatory food safety license identifier', required: false },
    ],
    conditionFields: [
      ...COMMON_STORAGE_CONDITIONS,
      { key: 'coldChainRequired', name: 'Cold Chain Required', dataType: 'BOOLEAN', description: 'Requires unbroken refrigerated/frozen transport' },
    ],
  },
  {
    key: 'pharmaceuticals_healthcare',
    name: 'Pharmaceuticals and Healthcare',
    description: 'Medicines, vaccines, medical devices, diagnostics, and clinical consumables.',
    supportsExpiry: true,
    requireExpiry: true,
    supportsManufacturingDate: true,
    supportsBatchNumber: true,
    supportsDynamicExpiryPricing: false,
    subcategories: [
      { key: 'medicines', name: 'Medicines & Formulations', description: 'Tablets, capsules, syrups, injectables', supportsExpiry: true, requireExpiry: true },
      { key: 'vaccines', name: 'Vaccines & Biologics', description: 'Cold-chain biologics and immunizations', supportsExpiry: true, requireExpiry: true },
      { key: 'medical_devices', name: 'Medical Devices', description: 'Monitors, infusion pumps, implants', supportsExpiry: true, requireExpiry: false },
      { key: 'surgical_equipment', name: 'Surgical Equipment', description: 'Instruments and surgical kits', supportsExpiry: true, requireExpiry: false },
      { key: 'diagnostics', name: 'Diagnostic Kits & Reagents', description: 'Test kits, strips, analyzers', supportsExpiry: true, requireExpiry: true },
      { key: 'consumables', name: 'Clinical Consumables', description: 'Syringes, gloves, bandages, PPE', supportsExpiry: true, requireExpiry: true },
    ],
    attributes: [
      { key: 'activeIngredient', name: 'Active Ingredient', dataType: 'TEXT', description: 'Active pharmaceutical ingredient (API) or primary material', required: false },
      { key: 'strength', name: 'Strength / Concentration', dataType: 'TEXT', description: 'Dosage strength (e.g., 500 mg, 100 IU/mL)', required: false },
      { key: 'dosageForm', name: 'Dosage Form', dataType: 'SELECT', description: 'Formulation or product form', required: false, allowedValues: ['Tablet', 'Capsule', 'Syrup', 'Injection / Vial', 'Cream / Ointment', 'Device / Hardware', 'Diagnostic Kit', 'Consumable'] },
      { key: 'regulatoryId', name: 'Regulatory Identifier', dataType: 'TEXT', description: 'NDC, CDSCO, FDA, or CE regulatory registration code', required: false },
      { key: 'prescriptionRequired', name: 'Prescription Required', dataType: 'BOOLEAN', description: 'Whether restricted to Rx dispensing', required: false },
      { key: 'sterile', name: 'Sterile Product', dataType: 'BOOLEAN', description: 'Sterilized prior to sealing', required: false },
    ],
    conditionFields: [
      ...COMMON_STORAGE_CONDITIONS,
      { key: 'coldChainRequired', name: 'Cold Chain Required', dataType: 'BOOLEAN', description: 'Requires continuous cold-chain monitoring' },
      { key: 'gmpCertifiedLine', name: 'GMP Line / Cleanroom', dataType: 'TEXT', description: 'GMP production suite or ISO class' },
    ],
  },
  {
    key: 'electronics_electrical',
    name: 'Electronics and Electrical Products',
    description: 'Consumer electronics, industrial electronics, components, batteries, and appliances.',
    supportsExpiry: false,
    requireExpiry: false,
    supportsManufacturingDate: true,
    supportsBatchNumber: true,
    supportsDynamicExpiryPricing: false,
    subcategories: [
      { key: 'mobile_phones', name: 'Mobile Phones & Tablets', description: 'Smartphones, tablets, wearables' },
      { key: 'computers', name: 'Computers & Laptops', description: 'Laptops, desktops, servers, workstations' },
      { key: 'components', name: 'Electronic Components', description: 'ICs, PCBs, sensors, semiconductors' },
      { key: 'batteries', name: 'Batteries & Power Packs', description: 'Li-ion cells, UPS batteries, power banks', supportsExpiry: true, requireExpiry: false },
      { key: 'appliances', name: 'Electrical Appliances', description: 'Home and commercial appliances' },
      { key: 'cables', name: 'Cables & Wiring', description: 'Power cables, fiber optic, harnesses' },
      { key: 'industrial_electronics', name: 'Industrial Electronics', description: 'PLCs, drives, inverters, switchgear' },
    ],
    attributes: [
      { key: 'model', name: 'Model Number', dataType: 'TEXT', description: 'Manufacturer model identifier', required: true },
      { key: 'serialNumber', name: 'Serial Number / Range', dataType: 'TEXT', description: 'Unit serial number or batch serial range', required: false },
      { key: 'voltage', name: 'Rated Voltage', dataType: 'NUMBER', description: 'Nominal operating voltage', unit: 'V', required: false, min: 0 },
      { key: 'powerConsumption', name: 'Power Consumption / Rating', dataType: 'NUMBER', description: 'Rated power draw or output', unit: 'W', required: false, min: 0 },
      { key: 'batteryCapacity', name: 'Battery Capacity', dataType: 'NUMBER', description: 'Battery energy or charge capacity', unit: 'mAh', allowedUnits: ['mAh', 'Wh', 'Ah', 'kWh'], required: false, min: 0 },
      { key: 'warrantyMonths', name: 'Warranty Period', dataType: 'NUMBER', description: 'Manufacturer warranty duration', unit: 'months', required: false, min: 0 },
      { key: 'technicalSpecs', name: 'Technical Specifications', dataType: 'TEXT', description: 'CPU, memory, IP rating, or key electrical specs', required: false },
      { key: 'rohsCompliant', name: 'RoHS Compliant', dataType: 'BOOLEAN', description: 'Restriction of Hazardous Substances compliance', required: false },
    ],
    conditionFields: [
      ...COMMON_STORAGE_CONDITIONS,
      { key: 'esdProtection', name: 'ESD Protection Level', dataType: 'TEXT', description: 'Electrostatic discharge packaging & handling spec' },
    ],
  },
  {
    key: 'clothing_textiles',
    name: 'Clothing, Textiles and Fashion',
    description: 'Apparel, fabrics, footwear, fashion accessories, and technical textiles.',
    supportsExpiry: false,
    requireExpiry: false,
    supportsManufacturingDate: true,
    supportsBatchNumber: true,
    supportsDynamicExpiryPricing: false,
    subcategories: [
      { key: 'apparel', name: 'Apparel & Garments', description: 'Shirts, trousers, dresses, outerwear' },
      { key: 'footwear', name: 'Footwear', description: 'Casual, formal, safety, and athletic footwear' },
      { key: 'fabrics', name: 'Woven & Knitted Fabrics', description: 'Raw and dyed fabric rolls' },
      { key: 'home_textiles', name: 'Home Textiles', description: 'Linens, towels, curtains, upholstery' },
      { key: 'accessories', name: 'Fashion Accessories', description: 'Bags, belts, scarves, headwear' },
    ],
    attributes: [
      { key: 'material', name: 'Primary Material', dataType: 'TEXT', description: 'Main textile material (e.g., Organic Cotton, Polyester)', required: true },
      { key: 'fabricComposition', name: 'Fabric Composition', dataType: 'TEXT', description: 'Blend percentages (e.g., 80% Cotton, 20% Elastane)', required: false },
      { key: 'size', name: 'Size / Dimensions', dataType: 'TEXT', description: 'Garment size or roll width/length', required: false },
      { key: 'colour', name: 'Colour', dataType: 'TEXT', description: 'Primary colour or Pantone code', required: false },
      { key: 'pattern', name: 'Pattern / Weave', dataType: 'TEXT', description: 'Solid, striped, twill, knit, etc.', required: false },
      { key: 'careInstructions', name: 'Care Instructions', dataType: 'TEXT', description: 'Washing, drying, ironing guidelines', required: false },
      { key: 'gsm', name: 'Fabric Weight (GSM)', dataType: 'NUMBER', description: 'Grams per square meter', unit: 'GSM', required: false, min: 1 },
    ],
    conditionFields: COMMON_STORAGE_CONDITIONS,
  },
  {
    key: 'cosmetics_personal_care',
    name: 'Cosmetics and Personal Care',
    description: 'Skincare, haircare, fragrances, hygiene, and beauty products.',
    supportsExpiry: true,
    requireExpiry: true,
    supportsManufacturingDate: true,
    supportsBatchNumber: true,
    supportsDynamicExpiryPricing: true,
    subcategories: [
      { key: 'skincare', name: 'Skincare', description: 'Creams, serums, cleansers, sunscreens' },
      { key: 'haircare', name: 'Haircare', description: 'Shampoos, conditioners, oils' },
      { key: 'fragrances', name: 'Fragrances', description: 'Perfumes, deodorants, body mists' },
      { key: 'hygiene', name: 'Personal Hygiene', description: 'Soaps, sanitizers, oral care' },
      { key: 'makeup', name: 'Color Cosmetics', description: 'Lipsticks, foundations, eye products' },
    ],
    attributes: [
      { key: 'ingredients', name: 'INCI Ingredients', dataType: 'TEXT', description: 'Full ingredient declaration', required: true },
      { key: 'netVolume', name: 'Net Weight / Volume', dataType: 'NUMBER', description: 'Volume or weight per unit', unit: 'ml', allowedUnits: ['ml', 'g', 'fl oz'], required: false, min: 0 },
      { key: 'periodAfterOpening', name: 'Period After Opening (PAO)', dataType: 'NUMBER', description: 'Months usable after opening', unit: 'months', required: false, min: 1 },
      { key: 'dermatologicallyTested', name: 'Dermatologically Tested', dataType: 'BOOLEAN', description: 'Dermatological safety tested', required: false },
    ],
    conditionFields: COMMON_STORAGE_CONDITIONS,
  },
  {
    key: 'chemicals_industrial',
    name: 'Chemicals and Industrial Materials',
    description: 'Industrial chemicals, laboratory reagents, paints, adhesives, polymers, and cleaners.',
    supportsExpiry: true,
    requireExpiry: false,
    supportsManufacturingDate: true,
    supportsBatchNumber: true,
    supportsDynamicExpiryPricing: false,
    subcategories: [
      { key: 'industrial_chemicals', name: 'Industrial Chemicals', description: 'Acids, alkalis, salts, process chemicals' },
      { key: 'laboratory_chemicals', name: 'Laboratory Chemicals & Reagents', description: 'Analytical and research-grade chemicals', supportsExpiry: true, requireExpiry: true },
      { key: 'paints', name: 'Paints & Coatings', description: 'Architectural and industrial coatings' },
      { key: 'adhesives', name: 'Adhesives & Sealants', description: 'Epoxies, resins, industrial glues' },
      { key: 'polymers', name: 'Polymers & Resins', description: 'Raw polymer resins and compounds' },
      { key: 'cleaning_chemicals', name: 'Cleaning & Sanitizing Chemicals', description: 'Industrial detergents and disinfectants' },
    ],
    attributes: [
      { key: 'casNumber', name: 'CAS Number', dataType: 'TEXT', description: 'Chemical Abstracts Service registry number', required: false },
      { key: 'purityGrade', name: 'Purity / Grade', dataType: 'TEXT', description: 'e.g., 99.5% Analytical Grade, Technical Grade', required: false },
      { key: 'hazardClass', name: 'GHS Hazard Class', dataType: 'SELECT', description: 'Primary hazard classification', required: false, allowedValues: ['Non-Hazardous', 'Flammable', 'Corrosive', 'Toxic', 'Oxidizer', 'Irritant', 'Environmental Hazard'] },
      { key: 'unNumber', name: 'UN Transport Number', dataType: 'TEXT', description: 'UN dangerous goods identifier (e.g., UN1203)', required: false },
      { key: 'sdsReference', name: 'SDS Reference', dataType: 'TEXT', description: 'Safety Data Sheet code or version', required: false },
      { key: 'concentration', name: 'Concentration', dataType: 'NUMBER', description: 'Active concentration percentage', unit: '%', required: false, min: 0, max: 100 },
    ],
    conditionFields: [
      ...COMMON_STORAGE_CONDITIONS,
      { key: 'ventilationRequirement', name: 'Ventilation & Containment', dataType: 'TEXT', description: 'Required ventilation, bunding, or inert gas blanket' },
    ],
  },
  {
    key: 'construction_materials',
    name: 'Construction and Building Materials',
    description: 'Cement, steel, bricks, timber, tiles, glass, pipes, and insulation.',
    supportsExpiry: false,
    requireExpiry: false,
    supportsManufacturingDate: true,
    supportsBatchNumber: true,
    supportsDynamicExpiryPricing: false,
    subcategories: [
      { key: 'cement', name: 'Cement & Concrete', description: 'OPC, PPC, ready-mix, mortar', supportsExpiry: true, requireExpiry: false },
      { key: 'steel', name: 'Structural Steel & Rebar', description: 'TMT bars, beams, plates, angles' },
      { key: 'bricks', name: 'Bricks & Blocks', description: 'Clay bricks, AAC blocks, pavers' },
      { key: 'timber', name: 'Timber & Plywood', description: 'Lumber, engineered wood, laminates' },
      { key: 'tiles', name: 'Tiles & Stone', description: 'Ceramic, porcelain, granite, marble' },
      { key: 'glass', name: 'Architectural Glass', description: 'Tempered, laminated, insulated glass' },
      { key: 'pipes', name: 'Pipes & Fittings', description: 'PVC, HDPE, GI, ductile iron pipes' },
      { key: 'insulation', name: 'Insulation & Waterproofing', description: 'Thermal and acoustic insulation materials' },
    ],
    attributes: [
      { key: 'materialGrade', name: 'Material Grade', dataType: 'TEXT', description: 'Standard grade (e.g., Fe500D, OPC 53, M30)', required: true },
      { key: 'dimensions', name: 'Dimensions', dataType: 'TEXT', description: 'Length × Width × Thickness or diameter', required: false },
      { key: 'weight', name: 'Unit Weight', dataType: 'NUMBER', description: 'Weight per piece/bag/meter', unit: 'kg', allowedUnits: ['kg', 'ton', 'g'], required: false, min: 0 },
      { key: 'strengthRating', name: 'Strength Rating', dataType: 'TEXT', description: 'Compressive or tensile strength (e.g., 53 MPa, 500 MPa)', required: false },
      { key: 'composition', name: 'Composition', dataType: 'TEXT', description: 'Chemical or material composition summary', required: false },
      { key: 'certifications', name: 'Standards & Certifications', dataType: 'TEXT', description: 'IS, ASTM, ISO, BIS certification codes', required: false },
    ],
    conditionFields: COMMON_STORAGE_CONDITIONS,
  },
  {
    key: 'automotive_transportation',
    name: 'Automotive and Transportation',
    description: 'Vehicles, spare parts, tyres, batteries, and automotive lubricants.',
    supportsExpiry: false,
    requireExpiry: false,
    supportsManufacturingDate: true,
    supportsBatchNumber: true,
    supportsDynamicExpiryPricing: false,
    subcategories: [
      { key: 'vehicles', name: 'Complete Vehicles', description: 'Passenger, commercial, and EV vehicles' },
      { key: 'spare_parts', name: 'Spare Parts & Assemblies', description: 'Engine, brake, suspension, body parts' },
      { key: 'tyres', name: 'Tyres & Tubes', description: 'Radial, bias, commercial, two-wheeler tyres' },
      { key: 'batteries', name: 'Automotive Batteries', description: 'SLI, AGM, and EV traction batteries', supportsExpiry: true, requireExpiry: false },
      { key: 'lubricants', name: 'Lubricants & Fluids', description: 'Engine oils, transmission fluids, coolants', supportsExpiry: true, requireExpiry: false },
    ],
    attributes: [
      { key: 'partNumber', name: 'OEM / Part Number', dataType: 'TEXT', description: 'Manufacturer part number', required: true },
      { key: 'compatibleModels', name: 'Compatible Vehicle Models', dataType: 'TEXT', description: 'Supported vehicle makes/models/years', required: false },
      { key: 'material', name: 'Material', dataType: 'TEXT', description: 'Primary construction material or compound', required: false },
      { key: 'dimensions', name: 'Dimensions / Spec Size', dataType: 'TEXT', description: 'Physical dimensions or tyre size (e.g., 205/55R16)', required: false },
      { key: 'warrantyMonths', name: 'Warranty Period', dataType: 'NUMBER', description: 'Warranty duration', unit: 'months', required: false, min: 0 },
      { key: 'viscosityGrade', name: 'Viscosity / Spec Grade', dataType: 'TEXT', description: 'SAE / API grade (e.g., 5W-30)', required: false, subcategoryKeys: ['lubricants'] },
    ],
    conditionFields: COMMON_STORAGE_CONDITIONS,
  },
  {
    key: 'machinery_tools',
    name: 'Machinery, Tools and Industrial Equipment',
    description: 'Industrial machinery, CNC equipment, hand/power tools, pumps, and generators.',
    supportsExpiry: false,
    requireExpiry: false,
    supportsManufacturingDate: true,
    supportsBatchNumber: true,
    supportsDynamicExpiryPricing: false,
    subcategories: [
      { key: 'heavy_machinery', name: 'Heavy & Production Machinery', description: 'CNCs, presses, conveyors, mixers' },
      { key: 'power_tools', name: 'Power Tools', description: 'Drills, grinders, saws, impact wrenches' },
      { key: 'hand_tools', name: 'Hand Tools & Calibration', description: 'Torque wrenches, precision gauges' },
      { key: 'pumps_compressors', name: 'Pumps & Compressors', description: 'Centrifugal pumps, air compressors' },
      { key: 'generators', name: 'Generators & Motors', description: 'Diesel/gas gensets, induction motors' },
    ],
    attributes: [
      { key: 'modelNumber', name: 'Model Number', dataType: 'TEXT', description: 'Equipment model designation', required: true },
      { key: 'serialNumber', name: 'Serial Number', dataType: 'TEXT', description: 'Machine serial identifier', required: false },
      { key: 'powerRating', name: 'Power / Capacity Rating', dataType: 'NUMBER', description: 'Rated mechanical or electrical output', unit: 'kW', allowedUnits: ['W', 'kW', 'HP'], required: false, min: 0 },
      { key: 'weight', name: 'Gross Weight', dataType: 'NUMBER', description: 'Machine weight', unit: 'kg', required: false, min: 0 },
      { key: 'warrantyMonths', name: 'Warranty Period', dataType: 'NUMBER', description: 'Manufacturer warranty in months', unit: 'months', required: false, min: 0 },
      { key: 'safetyCertification', name: 'Safety Certification', dataType: 'TEXT', description: 'CE, UL, OSHA, ISO safety standard', required: false },
    ],
    conditionFields: COMMON_STORAGE_CONDITIONS,
  },
  {
    key: 'furniture_household',
    name: 'Furniture and Household Products',
    description: 'Home and office furniture, kitchenware, lighting, and storage.',
    supportsExpiry: false,
    requireExpiry: false,
    supportsManufacturingDate: true,
    supportsBatchNumber: true,
    supportsDynamicExpiryPricing: false,
    subcategories: [
      { key: 'home_furniture', name: 'Home Furniture', description: 'Beds, sofas, tables, wardrobes' },
      { key: 'office_furniture', name: 'Office Furniture', description: 'Ergonomic chairs, desks, workstations' },
      { key: 'kitchenware', name: 'Kitchenware & Cookware', description: 'Utensils, cookware, tableware' },
      { key: 'lighting', name: 'Lighting & Fixtures', description: 'LED luminaires, lamps, panels' },
    ],
    attributes: [
      { key: 'material', name: 'Primary Material', dataType: 'TEXT', description: 'Teak wood, stainless steel, engineered wood, etc.', required: true },
      { key: 'dimensions', name: 'Dimensions (L×W×H)', dataType: 'TEXT', description: 'Overall assembled dimensions', required: false },
      { key: 'finishColor', name: 'Finish / Colour', dataType: 'TEXT', description: 'Surface finish or colour', required: false },
      { key: 'weightCapacity', name: 'Load / Weight Capacity', dataType: 'NUMBER', description: 'Maximum safe load', unit: 'kg', required: false, min: 0 },
      { key: 'warrantyMonths', name: 'Warranty Period', dataType: 'NUMBER', description: 'Warranty duration', unit: 'months', required: false, min: 0 },
    ],
    conditionFields: COMMON_STORAGE_CONDITIONS,
  },
  {
    key: 'paper_stationery',
    name: 'Paper, Books and Stationery',
    description: 'Printing paper, packaging board, books, and office stationery.',
    supportsExpiry: false,
    requireExpiry: false,
    supportsManufacturingDate: true,
    supportsBatchNumber: true,
    supportsDynamicExpiryPricing: false,
    subcategories: [
      { key: 'printing_paper', name: 'Printing & Office Paper', description: 'A4/A3 reams, coated/uncoated paper' },
      { key: 'packaging_paper', name: 'Kraft & Packaging Board', description: 'Paperboard and carton stock' },
      { key: 'books', name: 'Books & Publications', description: 'Printed books, manuals, journals' },
      { key: 'stationery', name: 'Office Stationery', description: 'Pens, notebooks, files, adhesives' },
    ],
    attributes: [
      { key: 'gsm', name: 'Paper Weight (GSM)', dataType: 'NUMBER', description: 'Grams per square meter', unit: 'GSM', required: false, min: 1 },
      { key: 'sheetSize', name: 'Format / Sheet Size', dataType: 'TEXT', description: 'A4, A3, Letter, or roll width', required: false },
      { key: 'recycledContent', name: 'Recycled Fiber Content', dataType: 'NUMBER', description: 'Percentage of recycled fiber', unit: '%', required: false, min: 0, max: 100 },
      { key: 'fscCertified', name: 'FSC Certified', dataType: 'BOOLEAN', description: 'Forest Stewardship Council certified', required: false },
    ],
    conditionFields: COMMON_STORAGE_CONDITIONS,
  },
  {
    key: 'metals_minerals',
    name: 'Metals, Minerals and Raw Materials',
    description: 'Ferrous/non-ferrous metals, alloys, ores, and industrial minerals.',
    supportsExpiry: false,
    requireExpiry: false,
    supportsManufacturingDate: true,
    supportsBatchNumber: true,
    supportsDynamicExpiryPricing: false,
    subcategories: [
      { key: 'ferrous_metals', name: 'Ferrous Metals & Alloys', description: 'Carbon steel, stainless steel, cast iron' },
      { key: 'non_ferrous_metals', name: 'Non-Ferrous Metals', description: 'Aluminum, copper, zinc, brass, titanium' },
      { key: 'ores_minerals', name: 'Ores & Industrial Minerals', description: 'Limestone, silica, bauxite, iron ore' },
    ],
    attributes: [
      { key: 'alloyOrGrade', name: 'Alloy / Mineral Grade', dataType: 'TEXT', description: 'e.g., SS304, AA6061, Electrolytic Copper', required: true },
      { key: 'purityPercent', name: 'Purity', dataType: 'NUMBER', description: 'Assayed purity percentage', unit: '%', required: false, min: 0, max: 100 },
      { key: 'form', name: 'Physical Form', dataType: 'SELECT', description: 'Supply form', required: false, allowedValues: ['Ingot / Billet', 'Coil / Sheet', 'Bar / Rod', 'Powder', 'Granules / Ore'] },
      { key: 'heatOrLotNo', name: 'Heat / Cast Number', dataType: 'TEXT', description: 'Smelter or mill heat number', required: false },
    ],
    conditionFields: COMMON_STORAGE_CONDITIONS,
  },
  {
    key: 'plastics_rubber_packaging',
    name: 'Plastics, Rubber and Packaging',
    description: 'Polymer films, molded parts, rubber goods, cartons, and industrial containers.',
    supportsExpiry: false,
    requireExpiry: false,
    supportsManufacturingDate: true,
    supportsBatchNumber: true,
    supportsDynamicExpiryPricing: false,
    subcategories: [
      { key: 'plastic_films', name: 'Plastic Sheets & Films', description: 'BOPP, LDPE, PET stretch & barrier films' },
      { key: 'molded_plastics', name: 'Molded Plastic Components', description: 'Injection & blow molded items' },
      { key: 'rubber_products', name: 'Rubber & Elastomers', description: 'Seals, gaskets, hoses, raw rubber' },
      { key: 'packaging_containers', name: 'Packaging Boxes & Containers', description: 'Corrugated boxes, HDPE drums, IBCs' },
    ],
    attributes: [
      { key: 'polymerType', name: 'Polymer / Elastomer Type', dataType: 'TEXT', description: 'HDPE, PP, PET, EPDM, Silicone, etc.', required: true },
      { key: 'foodGrade', name: 'Food-Contact Grade', dataType: 'BOOLEAN', description: 'Safe for food packaging contact', required: false },
      { key: 'recyclableCode', name: 'Resin / Recycling Code', dataType: 'TEXT', description: 'e.g., #1 PET, #2 HDPE, #5 PP', required: false },
      { key: 'dimensions', name: 'Dimensions / Thickness', dataType: 'TEXT', description: 'Size, volume, or micron thickness', required: false },
    ],
    conditionFields: COMMON_STORAGE_CONDITIONS,
  },
  {
    key: 'energy_fuels',
    name: 'Energy and Fuels',
    description: 'Liquid fuels, gases, biofuels, solar modules, and energy storage systems.',
    supportsExpiry: true,
    requireExpiry: false,
    supportsManufacturingDate: true,
    supportsBatchNumber: true,
    supportsDynamicExpiryPricing: false,
    subcategories: [
      { key: 'petroleum_fuels', name: 'Petroleum Fuels', description: 'Diesel, petrol, aviation fuel, kerosene' },
      { key: 'biofuels', name: 'Biofuels & Ethanol', description: 'Biodiesel, ethanol blends, biogas' },
      { key: 'lpg_gas', name: 'LPG & Industrial Gases', description: 'Cylinders, compressed or liquefied gases' },
      { key: 'solar_equipment', name: 'Solar Panels & Inverters', description: 'PV modules, MPPT inverters', supportsExpiry: false, requireExpiry: false },
    ],
    attributes: [
      { key: 'fuelOrEnergySpec', name: 'Specification / Standard', dataType: 'TEXT', description: 'e.g., BS-VI Diesel, EN 590, IEC 61215', required: true },
      { key: 'octaneOrCetane', name: 'Octane / Cetane / Efficiency', dataType: 'TEXT', description: 'Performance rating', required: false },
      { key: 'flashPoint', name: 'Flash Point', dataType: 'NUMBER', description: 'Minimum flash point temperature', unit: '°C', required: false },
      { key: 'ratedOutput', name: 'Rated Capacity / Output', dataType: 'NUMBER', description: 'Output rating for solar/storage', unit: 'W', allowedUnits: ['W', 'kW', 'kWh'], required: false, min: 0 },
    ],
    conditionFields: COMMON_STORAGE_CONDITIONS,
  },
  {
    key: 'livestock_animal_products',
    name: 'Livestock and Animal Products',
    description: 'Livestock, poultry, eggs, aquaculture, honey, wool, and hides.',
    supportsExpiry: true,
    requireExpiry: false,
    supportsManufacturingDate: false,
    supportsBatchNumber: true,
    supportsDynamicExpiryPricing: true,
    subcategories: [
      { key: 'live_animals', name: 'Livestock', description: 'Cattle, sheep, goats', supportsExpiry: false, requireExpiry: false },
      { key: 'poultry_eggs', name: 'Poultry & Eggs', description: 'Table eggs, hatching eggs, live poultry', supportsExpiry: true, requireExpiry: true },
      { key: 'aquaculture', name: 'Aquaculture', description: 'Farmed fish, shrimp, fingerlings', supportsExpiry: true, requireExpiry: false },
      { key: 'honey_apiary', name: 'Honey & Apiary Products', description: 'Raw honey, beeswax', supportsExpiry: true, requireExpiry: false },
      { key: 'wool_hides', name: 'Wool, Silk & Hides', description: 'Raw fleece, silk cocoons, leather hides', supportsExpiry: false, requireExpiry: false },
    ],
    attributes: [
      { key: 'speciesOrBreed', name: 'Species / Breed', dataType: 'TEXT', description: 'Animal species or product origin', required: true },
      { key: 'veterinaryCertNo', name: 'Veterinary Health Certificate', dataType: 'TEXT', description: 'Inspection or quarantine certificate ID', required: false },
      { key: 'antibioticFree', name: 'Antibiotic-Free Certified', dataType: 'BOOLEAN', description: 'Verified antibiotic-free lot', required: false },
      { key: 'averageWeight', name: 'Average Unit Weight', dataType: 'NUMBER', description: 'Average weight per unit/lot', unit: 'kg', required: false, min: 0 },
    ],
    conditionFields: COMMON_STORAGE_CONDITIONS,
  },
  {
    key: 'other_custom',
    name: 'Other / Custom Category',
    description: 'General or specialized products not covered by standard industry categories.',
    supportsExpiry: true,
    requireExpiry: false,
    supportsManufacturingDate: true,
    supportsBatchNumber: true,
    supportsDynamicExpiryPricing: false,
    subcategories: [
      { key: 'general_goods', name: 'General Supply-Chain Goods', description: 'Standard commercial items' },
      { key: 'specialty_custom', name: 'Specialty / Custom Product', description: 'Custom-defined attributes and conditions' },
    ],
    attributes: [
      { key: 'specificationSummary', name: 'Specification Summary', dataType: 'TEXT', description: 'Key technical or commercial specs', required: false },
      { key: 'modelOrPartCode', name: 'Model / Reference Code', dataType: 'TEXT', description: 'Internal or industry reference code', required: false },
      { key: 'warrantyMonths', name: 'Warranty Period (if applicable)', dataType: 'NUMBER', description: 'Warranty duration in months', unit: 'months', required: false, min: 0 },
    ],
    conditionFields: COMMON_STORAGE_CONDITIONS,
  },
];

export function findCategoryByKeyOrName(categoryInput?: string | null): CategoryDefinition | undefined {
  if (!categoryInput) return undefined;
  const norm = categoryInput.trim().toLowerCase();
  return CATEGORY_CATALOG.find(
    (c) => c.key.toLowerCase() === norm || c.name.toLowerCase() === norm
  );
}

export function findSubcategory(
  categoryDef: CategoryDefinition,
  subcategoryInput?: string | null
): SubcategoryDefinition | undefined {
  if (!subcategoryInput) return undefined;
  const norm = subcategoryInput.trim().toLowerCase();
  return categoryDef.subcategories.find(
    (s) => s.key.toLowerCase() === norm || s.name.toLowerCase() === norm
  );
}

export function getEffectiveCategoryPolicy(
  categoryInput?: string | null,
  subcategoryInput?: string | null
) {
  const cat = findCategoryByKeyOrName(categoryInput);
  if (!cat) {
    return {
      categoryDef: undefined,
      subcategoryDef: undefined,
      supportsExpiry: true,
      requireExpiry: false,
      supportsManufacturingDate: true,
      supportsBatchNumber: true,
      supportsDynamicExpiryPricing: false,
    };
  }
  const sub = findSubcategory(cat, subcategoryInput);
  return {
    categoryDef: cat,
    subcategoryDef: sub,
    supportsExpiry: sub?.supportsExpiry ?? cat.supportsExpiry,
    requireExpiry: sub?.requireExpiry ?? cat.requireExpiry,
    supportsManufacturingDate: sub?.supportsManufacturingDate ?? cat.supportsManufacturingDate,
    supportsBatchNumber: sub?.supportsBatchNumber ?? cat.supportsBatchNumber,
    supportsDynamicExpiryPricing: cat.supportsDynamicExpiryPricing,
  };
}
