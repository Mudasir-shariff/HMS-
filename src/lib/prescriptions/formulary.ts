import { CLINICAL_MEDICINES, type ClinicalMedicine } from '../data/medicines';
import { CATEGORY_CONFIG } from './category-config';
import type { DosageFormCategory, StructuredFoodRelation, VerifiedMedicineProduct } from './types';

interface FormularyEnrichmentRule {
  id: string;
  genericName: string;
  brandName?: string;
  dosageForm?: DosageFormCategory;
  strengthValue?: string;
  strengthUnit?: string;
  volumeValue?: string;
  volumeUnit?: string;
  activeIngredients: string[];
  allowedRoutes?: string[];
  allowedFoodRelations?: StructuredFoodRelation[];
  drugClass?: string;
  maxDailyNote?: string;
}

const ORAL_ALL: StructuredFoodRelation[] = [
  'before_food',
  'after_food',
  'with_food',
  'empty_stomach',
  'independent',
  'custom',
];

const EMPTY_STOMACH_PPI: StructuredFoodRelation[] = ['before_food', 'empty_stomach', 'custom'];

const INJECTION_IV_OR_IM = ['IV (Intravenous Bolus)', 'IM (Intramuscular)'];
const INJECTION_IM_ONLY = ['IM (Intramuscular)'];
const INJECTION_IV_ONLY = ['IV (Intravenous Bolus)', 'Slow IV Infusion'];
const INJECTION_SLOW_INFUSION = ['Slow IV Infusion'];

const ENRICHMENTS: Record<string, FormularyEnrichmentRule> = {
  'med-1': { id: 'med-1', genericName: 'Paracetamol', brandName: 'Dolo 650', strengthValue: '650', strengthUnit: 'mg', activeIngredients: ['Paracetamol'], allowedRoutes: ['Oral'], allowedFoodRelations: ORAL_ALL, drugClass: 'Analgesic / Antipyretic', maxDailyNote: 'Max adult dose: 4g/24h' },
  'med-2': { id: 'med-2', genericName: 'Amoxycillin + Clavulanic Acid', brandName: 'Augmentin 625', strengthValue: '625', strengthUnit: 'mg', activeIngredients: ['Amoxycillin', 'Clavulanic Acid'], allowedRoutes: ['Oral'], allowedFoodRelations: ['before_food', 'with_food', 'after_food', 'custom'], drugClass: 'Antibiotic (Penicillin)' },
  'med-3': { id: 'med-3', genericName: 'Pantoprazole', brandName: 'Pan 40', strengthValue: '40', strengthUnit: 'mg', activeIngredients: ['Pantoprazole'], allowedRoutes: ['Oral'], allowedFoodRelations: EMPTY_STOMACH_PPI, drugClass: 'PPI Antacid' },
  'med-4': { id: 'med-4', genericName: 'Cetirizine', brandName: 'Cetzine', strengthValue: '10', strengthUnit: 'mg', activeIngredients: ['Cetirizine'], allowedRoutes: ['Oral'], allowedFoodRelations: ORAL_ALL, drugClass: 'Antihistamine' },
  'med-5': { id: 'med-5', genericName: 'Azithromycin', brandName: 'Azee 500', strengthValue: '500', strengthUnit: 'mg', activeIngredients: ['Azithromycin'], allowedRoutes: ['Oral'], allowedFoodRelations: ORAL_ALL, drugClass: 'Antibiotic (Macrolide)' },
  'med-6': { id: 'med-6', genericName: 'Metformin', brandName: 'Glycomet 500', strengthValue: '500', strengthUnit: 'mg', activeIngredients: ['Metformin'], allowedRoutes: ['Oral'], allowedFoodRelations: ['with_food', 'after_food', 'custom'], drugClass: 'Antidiabetic (Biguanide)' },
  'med-7': { id: 'med-7', genericName: 'Telmisartan', brandName: 'Telma 40', strengthValue: '40', strengthUnit: 'mg', activeIngredients: ['Telmisartan'], allowedRoutes: ['Oral'], allowedFoodRelations: ['independent', 'after_food', 'before_food', 'custom'], drugClass: 'Antihypertensive (ARB)' },
  'med-8': { id: 'med-8', genericName: 'Amlodipine', brandName: 'Amlong 5', strengthValue: '5', strengthUnit: 'mg', activeIngredients: ['Amlodipine'], allowedRoutes: ['Oral'], allowedFoodRelations: ['independent', 'after_food', 'before_food', 'custom'], drugClass: 'Antihypertensive (CCB)' },
  'med-9': { id: 'med-9', genericName: 'Omeprazole', brandName: 'Omez 20', strengthValue: '20', strengthUnit: 'mg', activeIngredients: ['Omeprazole'], allowedRoutes: ['Oral'], allowedFoodRelations: EMPTY_STOMACH_PPI, drugClass: 'PPI Antacid' },
  'med-10': { id: 'med-10', genericName: 'Ibuprofen', brandName: 'Brufen 400', strengthValue: '400', strengthUnit: 'mg', activeIngredients: ['Ibuprofen'], allowedRoutes: ['Oral'], allowedFoodRelations: ['after_food', 'with_food', 'custom'], drugClass: 'NSAID' },
  'med-11': { id: 'med-11', genericName: 'Ambroxol + Guaiphenesin + Terbutaline', brandName: 'Ascoril-D', volumeValue: '100', volumeUnit: 'ml', activeIngredients: ['Ambroxol', 'Guaiphenesin', 'Terbutaline'], allowedRoutes: ['Oral'], allowedFoodRelations: ORAL_ALL },
  'med-12': { id: 'med-12', genericName: 'Aluminium Hydroxide + Magnesium Hydroxide + Simethicone', brandName: 'Gelusil', volumeValue: '200', volumeUnit: 'ml', activeIngredients: ['Aluminium Hydroxide', 'Magnesium Hydroxide', 'Simethicone'], allowedRoutes: ['Oral'], allowedFoodRelations: ['after_food', 'before_food', 'independent', 'custom'] },
  'med-13': { id: 'med-13', genericName: 'Ceftriaxone', brandName: 'Monocef 1g', strengthValue: '1', strengthUnit: 'g', activeIngredients: ['Ceftriaxone'], allowedRoutes: INJECTION_IV_OR_IM, drugClass: 'Antibiotic (Cephalosporin)' },
  'med-14': { id: 'med-14', genericName: 'Ondansetron', brandName: 'Emeset', strengthValue: '4', strengthUnit: 'mg', volumeValue: '2', volumeUnit: 'ml', activeIngredients: ['Ondansetron'], allowedRoutes: INJECTION_IV_OR_IM, drugClass: 'Antiemetic' },
  'med-15': { id: 'med-15', genericName: 'Diclofenac Sodium', brandName: 'Voveran', strengthValue: '75', strengthUnit: 'mg', volumeValue: '3', volumeUnit: 'ml', activeIngredients: ['Diclofenac'], allowedRoutes: INJECTION_IM_ONLY, drugClass: 'NSAID', maxDailyNote: 'Parenteral max: 150mg/24h (max 2 days)' },
  'med-16': { id: 'med-16', genericName: 'Multivitamin + Zinc', brandName: 'Becadexamin', activeIngredients: ['Multivitamins', 'Zinc'], allowedRoutes: ['Oral'], allowedFoodRelations: ORAL_ALL, drugClass: 'Nutritional Supplement' },
  'med-19': { id: 'med-19', genericName: 'Vitamin B-Complex with B12 Syrup', brandName: 'Becosules', volumeValue: '100', volumeUnit: 'ml', activeIngredients: ['Vitamin B-Complex', 'Vitamin B12'], allowedRoutes: ['Oral'], allowedFoodRelations: ORAL_ALL, drugClass: 'Nutritional Supplement' },
  'med-24': { id: 'med-24', genericName: 'Tramadol', brandName: 'Tramazac', strengthValue: '50', strengthUnit: 'mg', volumeValue: '1', volumeUnit: 'ml', activeIngredients: ['Tramadol'], allowedRoutes: INJECTION_IV_OR_IM, drugClass: 'Opioid Analgesic' },
  'med-25': { id: 'med-25', genericName: 'Salbutamol', brandName: 'Asthalin', dosageForm: 'inhaler', strengthValue: '100', strengthUnit: 'mcg/puff', activeIngredients: ['Salbutamol'], allowedRoutes: ['Oral Inhalation (MDI)', 'Oral Inhalation via Spacer'], drugClass: 'Bronchodilator (SABA)' },
  'med-20': { id: 'med-20', genericName: 'Oral Rehydration Salts (WHO)', brandName: 'ORS', dosageForm: 'sachet', strengthValue: '20.5', strengthUnit: 'g', activeIngredients: ['Sodium Chloride', 'Potassium Chloride', 'Sodium Citrate', 'Dextrose'], allowedRoutes: ['Oral'] },
  'med-43': { id: 'med-43', genericName: 'Piroxicam', strengthValue: '20', strengthUnit: 'mg', activeIngredients: ['Piroxicam'], allowedRoutes: ['Dispersible (Oral)', 'Oral'], drugClass: 'NSAID' },
  'med-44': { id: 'med-44', genericName: 'Ketorolac Tromethamine', strengthValue: '10', strengthUnit: 'mg', activeIngredients: ['Ketorolac'], allowedRoutes: ['Dispersible (Oral)', 'Oral'], drugClass: 'NSAID' },
  'med-48': { id: 'med-48', genericName: 'Piroxicam', strengthValue: '20', strengthUnit: 'mg', activeIngredients: ['Piroxicam'], allowedRoutes: ['Sublingual'], drugClass: 'NSAID' },
  'med-76': { id: 'med-76', genericName: 'Paracetamol (IV Infusion)', strengthValue: '1', strengthUnit: 'g', volumeValue: '100', volumeUnit: 'ml', activeIngredients: ['Paracetamol'], allowedRoutes: INJECTION_SLOW_INFUSION, drugClass: 'Analgesic / Antipyretic' },
  'med-77': { id: 'med-77', genericName: 'Ibuprofen (IV Infusion)', brandName: 'Ibugesic', activeIngredients: ['Ibuprofen'], allowedRoutes: INJECTION_SLOW_INFUSION, drugClass: 'NSAID' },
  'med-78': { id: 'med-78', genericName: 'Diclofenac Sodium (in 100ml NS)', strengthValue: '150', strengthUnit: 'mg', volumeValue: '100', volumeUnit: 'ml', activeIngredients: ['Diclofenac'], allowedRoutes: INJECTION_SLOW_INFUSION, drugClass: 'NSAID', maxDailyNote: 'Max adult dose: 150mg in 24h' },
  'med-79': { id: 'med-79', genericName: 'Drotaverine (in 100ml NS)', brandName: 'Drotin', strengthValue: '40', strengthUnit: 'mg', volumeValue: '100', volumeUnit: 'ml', activeIngredients: ['Drotaverine'], allowedRoutes: INJECTION_SLOW_INFUSION },
  'med-80': { id: 'med-80', genericName: 'Dexamethasone Sodium Phosphate', brandName: 'Dexona', strengthValue: '4', strengthUnit: 'mg/ml', volumeValue: '2', volumeUnit: 'ml', activeIngredients: ['Dexamethasone'], allowedRoutes: ['IV (Diluted)', 'Slow IV Infusion', 'IM (Intramuscular)'], drugClass: 'Corticosteroid' },
  'med-81': { id: 'med-81', genericName: 'Diclofenac Sodium (in 100ml NS)', strengthValue: '75', strengthUnit: 'mg', volumeValue: '100', volumeUnit: 'ml', activeIngredients: ['Diclofenac'], allowedRoutes: INJECTION_SLOW_INFUSION, drugClass: 'NSAID', maxDailyNote: 'Parenteral max: 150mg/24h' },
  'med-82': { id: 'med-82', genericName: 'Ketorolac Tromethamine', strengthValue: '30', strengthUnit: 'mg', volumeValue: '1', volumeUnit: 'ml', activeIngredients: ['Ketorolac'], allowedRoutes: INJECTION_IM_ONLY, drugClass: 'NSAID' },
  'med-83': { id: 'med-83', genericName: 'Piroxicam', strengthValue: '20', strengthUnit: 'mg', volumeValue: '1', volumeUnit: 'ml', activeIngredients: ['Piroxicam'], allowedRoutes: INJECTION_IM_ONLY, drugClass: 'NSAID' },
  'med-84': { id: 'med-84', genericName: 'Pantoprazole', brandName: 'Pantop', strengthValue: '40', strengthUnit: 'mg', activeIngredients: ['Pantoprazole'], allowedRoutes: INJECTION_IV_ONLY, drugClass: 'PPI Antacid' },
  'med-85': { id: 'med-85', genericName: 'Metoclopramide', brandName: 'Perinorm', strengthValue: '10', strengthUnit: 'mg', volumeValue: '2', volumeUnit: 'ml', activeIngredients: ['Metoclopramide'], allowedRoutes: INJECTION_IV_OR_IM, drugClass: 'Antiemetic' },
  'med-86': { id: 'med-86', genericName: 'Hydrocortisone Sodium Succinate', brandName: 'Hydrocort', strengthValue: '100', strengthUnit: 'mg', activeIngredients: ['Hydrocortisone'], allowedRoutes: INJECTION_IV_OR_IM, drugClass: 'Corticosteroid' },
  'med-87': { id: 'med-87', genericName: 'Etofylline + Theophylline', brandName: 'Deriphyllin', volumeValue: '2', volumeUnit: 'ml', activeIngredients: ['Etofylline', 'Theophylline'], allowedRoutes: INJECTION_IV_OR_IM, drugClass: 'Bronchodilator' },
  'med-88': { id: 'med-88', genericName: 'Furosemide', brandName: 'Lasix', strengthValue: '20', strengthUnit: 'mg', volumeValue: '2', volumeUnit: 'ml', activeIngredients: ['Furosemide'], allowedRoutes: INJECTION_IV_OR_IM, drugClass: 'Loop Diuretic' },
  'med-89': { id: 'med-89', genericName: 'Triamcinolone Acetonide', brandName: 'Avcort', strengthValue: '40', strengthUnit: 'mg', volumeValue: '1', volumeUnit: 'ml', activeIngredients: ['Triamcinolone'], allowedRoutes: ['IM (Intramuscular)', 'Intra-articular'], drugClass: 'Corticosteroid' },
  'med-90': { id: 'med-90', genericName: 'Clonidine', strengthValue: '150', strengthUnit: 'mcg', volumeValue: '1', volumeUnit: 'ml', activeIngredients: ['Clonidine'], allowedRoutes: INJECTION_IV_OR_IM, drugClass: 'Antihypertensive' },
  'med-102': { id: 'med-102', genericName: 'Ceftriaxone + Sulbactam', strengthValue: '1.5', strengthUnit: 'g', activeIngredients: ['Ceftriaxone', 'Sulbactam'], allowedRoutes: INJECTION_IV_OR_IM, drugClass: 'Antibiotic (Cephalosporin)' },
  'med-103': { id: 'med-103', genericName: 'Gentamicin', strengthValue: '80', strengthUnit: 'mg', volumeValue: '2', volumeUnit: 'ml', activeIngredients: ['Gentamicin'], allowedRoutes: INJECTION_IV_OR_IM, drugClass: 'Antibiotic (Aminoglycoside)' },
  'med-104': { id: 'med-104', genericName: 'Amikacin', brandName: 'Amicin', strengthValue: '500', strengthUnit: 'mg', volumeValue: '2', volumeUnit: 'ml', activeIngredients: ['Amikacin'], allowedRoutes: INJECTION_IV_OR_IM, drugClass: 'Antibiotic (Aminoglycoside)' },
  'med-105': { id: 'med-105', genericName: 'Metronidazole', brandName: 'Metrogyl IV', strengthValue: '500', strengthUnit: 'mg', volumeValue: '100', volumeUnit: 'ml', activeIngredients: ['Metronidazole'], allowedRoutes: INJECTION_SLOW_INFUSION, drugClass: 'Antibiotic (Nitroimidazole)' },
  'med-106': { id: 'med-106', genericName: 'Ofloxacin IV', strengthValue: '200', strengthUnit: 'mg', volumeValue: '100', volumeUnit: 'ml', activeIngredients: ['Ofloxacin'], allowedRoutes: INJECTION_SLOW_INFUSION, drugClass: 'Antibiotic (Fluoroquinolone)' },
  'med-107': { id: 'med-107', genericName: 'Linezolid IV', strengthValue: '600', strengthUnit: 'mg', volumeValue: '300', volumeUnit: 'ml', activeIngredients: ['Linezolid'], allowedRoutes: INJECTION_SLOW_INFUSION, drugClass: 'Antibiotic (Oxazolidinone)' },
  'med-108': { id: 'med-108', genericName: 'Piperacillin + Tazobactam', strengthValue: '4.5', strengthUnit: 'g', activeIngredients: ['Piperacillin', 'Tazobactam'], allowedRoutes: INJECTION_SLOW_INFUSION, drugClass: 'Antibiotic (Penicillin)' },
  'med-109': { id: 'med-109', genericName: 'Vancomycin', strengthValue: '1', strengthUnit: 'g', activeIngredients: ['Vancomycin'], allowedRoutes: INJECTION_SLOW_INFUSION, drugClass: 'Antibiotic (Glycopeptide)' },
  'med-110': { id: 'med-110', genericName: 'Meropenem', strengthValue: '1', strengthUnit: 'g', activeIngredients: ['Meropenem'], allowedRoutes: INJECTION_IV_ONLY, drugClass: 'Antibiotic (Carbapenem)' },
  'med-111': { id: 'med-111', genericName: 'Imipenem + Cilastatin', strengthValue: '500', strengthUnit: 'mg', activeIngredients: ['Imipenem', 'Cilastatin'], allowedRoutes: INJECTION_SLOW_INFUSION, drugClass: 'Antibiotic (Carbapenem)' },
  'med-112': { id: 'med-112', genericName: 'Ertapenem', strengthValue: '1', strengthUnit: 'g', activeIngredients: ['Ertapenem'], allowedRoutes: INJECTION_IV_OR_IM, drugClass: 'Antibiotic (Carbapenem)' },
  'med-113': { id: 'med-113', genericName: 'Tigecycline', strengthValue: '50', strengthUnit: 'mg', activeIngredients: ['Tigecycline'], allowedRoutes: INJECTION_SLOW_INFUSION, drugClass: 'Antibiotic (Glycylcycline)' },
  'med-114': { id: 'med-114', genericName: 'Teicoplanin', strengthValue: '400', strengthUnit: 'mg', activeIngredients: ['Teicoplanin'], allowedRoutes: INJECTION_IV_OR_IM, drugClass: 'Antibiotic (Glycopeptide)' },
  'med-115': { id: 'med-115', genericName: 'Heraft Syrup', brandName: 'Heraft', activeIngredients: ['Heraft'], allowedRoutes: ['Oral'], allowedFoodRelations: ORAL_ALL },
  'med-116': { id: 'med-116', genericName: 'Ranidom Raft Suspension', brandName: 'Ranidom Raft', dosageForm: 'oral_suspension', activeIngredients: ['Domperidone', 'Alginate'], allowedRoutes: ['Oral'], allowedFoodRelations: ORAL_ALL },
  'med-117': { id: 'med-117', genericName: 'Neeri Herbal Syrup', brandName: 'Neeri', activeIngredients: ['Neeri'], allowedRoutes: ['Oral'], allowedFoodRelations: ORAL_ALL },
  'med-118': { id: 'med-118', genericName: 'Ambroxol + Terbutaline + Guaiphenesin Syrup', activeIngredients: ['Ambroxol', 'Terbutaline', 'Guaiphenesin'], allowedRoutes: ['Oral'], allowedFoodRelations: ORAL_ALL },
  'med-119': { id: 'med-119', genericName: 'Dextromethorphan + Chlorpheniramine + Phenylephrine Syrup', activeIngredients: ['Dextromethorphan', 'Chlorpheniramine Maleate', 'Phenylephrine'], allowedRoutes: ['Oral'], allowedFoodRelations: ORAL_ALL },
  'med-120': { id: 'med-120', genericName: 'Pheniramine Maleate', brandName: 'Avil', strengthValue: '25', strengthUnit: 'mg', activeIngredients: ['Pheniramine'], allowedRoutes: ['Oral'], allowedFoodRelations: ORAL_ALL, drugClass: 'Antihistamine' },
};

const ADDITIONAL_VERIFIED_PRODUCTS: VerifiedMedicineProduct[] = [
  {
    id: 'med-ext-1',
    genericName: 'Paracetamol Oral Suspension',
    brandName: 'Calpol 250',
    displayName: 'Paracetamol 250mg/5ml Oral Suspension (Calpol)',
    dosageForm: 'oral_suspension',
    strengthValue: '250',
    strengthUnit: 'mg/5ml',
    volumeValue: '60',
    volumeUnit: 'ml',
    packUnit: 'bottle',
    activeIngredients: ['Paracetamol'],
    allowedRoutes: ['Oral'],
    allowedFoodRelations: ORAL_ALL,
    isVerified: true,
  },
  {
    id: 'med-ext-2',
    genericName: 'Budesonide Nebuliser Suspension',
    brandName: 'Budecort 0.5mg Respule',
    displayName: 'Budesonide 0.5mg/2ml Nebulisation Respule (Budecort)',
    dosageForm: 'nebulisation',
    strengthValue: '0.5',
    strengthUnit: 'mg/2ml',
    volumeValue: '2',
    volumeUnit: 'ml',
    packUnit: 'respules',
    activeIngredients: ['Budesonide'],
    allowedRoutes: ['Nebulisation (Mask / Mouthpiece)'],
    allowedFoodRelations: ['not_applicable'],
    drugClass: 'Corticosteroid',
    isVerified: true,
  },
  {
    id: 'med-ext-3',
    genericName: 'Moxifloxacin Eye Drops',
    brandName: 'Vigamox 0.5%',
    displayName: 'Moxifloxacin 0.5% Eye Drops',
    dosageForm: 'eye_drops',
    strengthValue: '0.5',
    strengthUnit: '% w/v',
    volumeValue: '5',
    volumeUnit: 'ml',
    packUnit: 'bottle',
    activeIngredients: ['Moxifloxacin'],
    allowedRoutes: ['Ophthalmic (Eye)'],
    allowedFoodRelations: ['not_applicable'],
    drugClass: 'Antibiotic (Fluoroquinolone)',
    isVerified: true,
  },
  {
    id: 'med-ext-4',
    genericName: 'Ciprofloxacin + Dexamethasone Ear Drops',
    brandName: 'Ciplox-D Ear Drops',
    displayName: 'Ciprofloxacin 0.3% + Dexamethasone 0.1% Ear Drops',
    dosageForm: 'ear_drops',
    strengthValue: '0.3%/0.1%',
    strengthUnit: '% w/v',
    volumeValue: '10',
    volumeUnit: 'ml',
    packUnit: 'bottle',
    activeIngredients: ['Ciprofloxacin', 'Dexamethasone'],
    allowedRoutes: ['Otic (Ear)'],
    allowedFoodRelations: ['not_applicable'],
    isVerified: true,
  },
  {
    id: 'med-ext-5',
    genericName: 'Xylometazoline Nasal Drops',
    brandName: 'Otrivin 0.1%',
    displayName: 'Xylometazoline 0.1% Nasal Drops (Otrivin)',
    dosageForm: 'nasal_drops',
    strengthValue: '0.1',
    strengthUnit: '% w/v',
    volumeValue: '10',
    volumeUnit: 'ml',
    packUnit: 'bottle',
    activeIngredients: ['Xylometazoline'],
    allowedRoutes: ['Intranasal'],
    allowedFoodRelations: ['not_applicable'],
    isVerified: true,
  },
  {
    id: 'med-ext-6',
    genericName: 'Fluticasone Propionate Nasal Spray',
    brandName: 'Flomist',
    displayName: 'Fluticasone 50mcg Nasal Spray (Flomist)',
    dosageForm: 'nasal_spray',
    strengthValue: '50',
    strengthUnit: 'mcg/spray',
    packUnit: 'bottle',
    activeIngredients: ['Fluticasone'],
    allowedRoutes: ['Intranasal Spray'],
    allowedFoodRelations: ['not_applicable'],
    isVerified: true,
  },
  {
    id: 'med-ext-7',
    genericName: 'Diclofenac Diethylamine + Linseed Oil + Methyl Salicylate Gel',
    brandName: 'Omnigel',
    displayName: 'Diclofenac Topical Gel 30g (Omnigel)',
    dosageForm: 'gel',
    strengthValue: '1.16',
    strengthUnit: '% w/w',
    packUnit: 'tube',
    activeIngredients: ['Diclofenac'],
    allowedRoutes: ['Topical'],
    allowedFoodRelations: ['not_applicable'],
    drugClass: 'NSAID',
    isVerified: true,
  },
  {
    id: 'med-ext-8',
    genericName: 'Mupirocin Ointment',
    brandName: 'T-Bact 2%',
    displayName: 'Mupirocin 2% Ointment (T-Bact)',
    dosageForm: 'ointment',
    strengthValue: '2',
    strengthUnit: '% w/w',
    packUnit: 'tube',
    activeIngredients: ['Mupirocin'],
    allowedRoutes: ['Topical'],
    allowedFoodRelations: ['not_applicable'],
    isVerified: true,
  },
  {
    id: 'med-ext-9',
    genericName: 'Betamethasone + Neomycin Cream',
    brandName: 'Betnovate-N',
    displayName: 'Betamethasone + Neomycin Cream (Betnovate-N)',
    dosageForm: 'cream',
    strengthValue: '0.1%/0.5%',
    strengthUnit: '% w/w',
    packUnit: 'tube',
    activeIngredients: ['Betamethasone', 'Neomycin'],
    allowedRoutes: ['Topical'],
    allowedFoodRelations: ['not_applicable'],
    isVerified: true,
  },
  {
    id: 'med-ext-10',
    genericName: 'Ispaghula Husk Powder',
    brandName: 'Sat-Isabgol',
    displayName: 'Ispaghula Husk Oral Powder',
    dosageForm: 'powder',
    strengthValue: '100',
    strengthUnit: 'g',
    packUnit: 'jar',
    activeIngredients: ['Ispaghula Husk'],
    allowedRoutes: ['Oral'],
    allowedFoodRelations: ORAL_ALL,
    isVerified: true,
  },
  {
    id: 'med-ext-11',
    genericName: 'Buprenorphine Transdermal Patch',
    brandName: 'Buvalor 10mcg/hr',
    displayName: 'Buprenorphine 10mcg/hr Transdermal Patch',
    dosageForm: 'patch',
    strengthValue: '10',
    strengthUnit: 'mcg/hr',
    packUnit: 'patch',
    activeIngredients: ['Buprenorphine'],
    allowedRoutes: ['Transdermal'],
    allowedFoodRelations: ['not_applicable'],
    isVerified: true,
  },
  {
    id: 'med-ext-12',
    genericName: 'Diclofenac Sodium Suppository',
    brandName: 'Jonac 50mg Suppository',
    displayName: 'Diclofenac Sodium 50mg Rectal Suppository',
    dosageForm: 'suppository',
    strengthValue: '50',
    strengthUnit: 'mg',
    packUnit: 'suppository',
    activeIngredients: ['Diclofenac'],
    allowedRoutes: ['Rectal'],
    allowedFoodRelations: ['not_applicable'],
    drugClass: 'NSAID',
    isVerified: true,
  },
];

function inferBaseIngredients(name: string): string[] {
  const cleaned = name
    .replace(/^(Inj\.|Tab\.|Syrup)\s+/i, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/\b\d+(?:\.\d+)?\s*(?:mg|g|mcg|ml|iu|%)\b/gi, '')
    .replace(/\b(?:SR|IV|IM|NS|Slow Infusion|in Dilution|Dispersible|Sublingual|Tablet)\b/gi, '');
  return cleaned
    .split('+')
    .map((s) => s.trim())
    .filter((s) => s.length >= 3);
}

function inferStrength(name: string): { value?: string; unit?: string } {
  const match = name.match(/(\d+(?:\.\d+)?)\s*(mg\/5ml|mg\/ml|mcg\/ml|mcg\/puff|mg|mcg|g|iu)/i);
  if (!match) return {};
  return { value: match[1], unit: match[2].toLowerCase() };
}

function inferVolume(name: string): { value?: string; unit?: string } {
  const match = name.match(/\b(\d+(?:\.\d+)?)\s*(ml)\b/i);
  if (!match) return {};
  return { value: match[1], unit: 'ml' };
}

function inferInjectionRoutesFromLegacy(med: ClinicalMedicine): string[] {
  const routeHint = (med.defaultRoute || med.name).toLowerCase();
  if (routeHint.includes('intra-articular')) return ['IM (Intramuscular)', 'Intra-articular'];
  if (routeHint.includes('slow') || routeHint.includes('infusion') || routeHint.includes('100ml')) {
    return ['Slow IV Infusion'];
  }
  if (routeHint.includes('dilut')) return ['IV (Diluted)', 'Slow IV Infusion'];
  if (routeHint.includes('iv') && routeHint.includes('im')) return ['IV (Intravenous Bolus)', 'IM (Intramuscular)'];
  if (/\bim\b/.test(routeHint)) return ['IM (Intramuscular)'];
  if (/\biv\b/.test(routeHint)) return ['IV (Intravenous Bolus)', 'Slow IV Infusion'];
  return CATEGORY_CONFIG.injection.allowedRoutes;
}

function convertLegacyMedicine(med: ClinicalMedicine): VerifiedMedicineProduct {
  const rule = ENRICHMENTS[med.id];
  const form: DosageFormCategory =
    rule?.dosageForm ||
    (med.drug_type === 'other' && med.name.toLowerCase().includes('sachet')
      ? 'sachet'
      : med.drug_type === 'other' && med.name.toLowerCase().includes('inhaler')
      ? 'inhaler'
      : (med.drug_type as DosageFormCategory));

  const cfg = CATEGORY_CONFIG[form] || CATEGORY_CONFIG.other;
  const parsedStrength = inferStrength(med.name);
  const parsedVolume = inferVolume(med.name);

  let allowedRoutes = rule?.allowedRoutes;
  if (!allowedRoutes) {
    if (form === 'injection') {
      allowedRoutes = inferInjectionRoutesFromLegacy(med);
    } else if (form === 'tablet' || form === 'capsule' || form === 'syrup' || form === 'sachet') {
      allowedRoutes = ['Oral'];
    } else {
      allowedRoutes = cfg.allowedRoutes;
    }
  }

  return {
    id: med.id,
    genericName:
      rule?.genericName ||
      med.name.replace(/^(Inj\.|Tab\.|Syrup)\s+/i, '').replace(/\([^)]*\)/g, '').trim(),
    brandName: rule?.brandName,
    displayName: med.name,
    dosageForm: form,
    strengthValue: rule?.strengthValue || parsedStrength.value,
    strengthUnit: rule?.strengthUnit || parsedStrength.unit,
    volumeValue: rule?.volumeValue || parsedVolume.value,
    volumeUnit: rule?.volumeUnit || parsedVolume.unit,
    packUnit: med.unit || cfg.dispensingUnit,
    activeIngredients: rule?.activeIngredients || inferBaseIngredients(med.name),
    allowedRoutes,
    allowedFoodRelations:
      rule?.allowedFoodRelations ||
      (cfg.supportsFoodTiming ? ORAL_ALL : ['not_applicable']),
    drugClass: rule?.drugClass,
    maxDailyNote: rule?.maxDailyNote,
    isVerified: true,
  };
}

export const VERIFIED_FORMULARY: VerifiedMedicineProduct[] = [
  ...CLINICAL_MEDICINES.map(convertLegacyMedicine),
  ...ADDITIONAL_VERIFIED_PRODUCTS,
];

export function searchFormulary(
  query: string,
  categoryFilter: DosageFormCategory | 'all' = 'all',
  strengthFilter = ''
): VerifiedMedicineProduct[] {
  const q = query.trim().toLowerCase();
  const sQ = strengthFilter.trim().toLowerCase();

  return VERIFIED_FORMULARY.filter((item) => {
    if (categoryFilter !== 'all' && item.dosageForm !== categoryFilter) {
      return false;
    }
    if (sQ) {
      const strengthText = `${item.strengthValue || ''}${item.strengthUnit || ''}`.toLowerCase();
      if (!strengthText.includes(sQ) && !item.displayName.toLowerCase().includes(sQ)) {
        return false;
      }
    }
    if (!q) return true;

    return (
      item.displayName.toLowerCase().includes(q) ||
      item.genericName.toLowerCase().includes(q) ||
      (item.brandName || '').toLowerCase().includes(q) ||
      item.activeIngredients.some((ing) => ing.toLowerCase().includes(q)) ||
      item.dosageForm.replace(/_/g, ' ').toLowerCase().includes(q) ||
      (item.drugClass || '').toLowerCase().includes(q)
    );
  });
}
