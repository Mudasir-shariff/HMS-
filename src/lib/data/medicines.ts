/**
 * Standard Clinical Medication Formulary
 * Complete OPD & IP clinical medicines catalog for doctor prescribing.
 * Drug names, strengths, units, and injection routes verified against Indian formulary standards.
 */

export interface ClinicalMedicine {
  id: string;
  name: string;
  drug_type: 'tablet' | 'capsule' | 'syrup' | 'injection' | 'other';
  unit?: string;
  defaultRoute?: string;
  defaultFrequency?: 'stat' | 'od' | 'bd' | 'tds';
  defaultDays?: number;
}

export const CLINICAL_MEDICINES: ClinicalMedicine[] = [
  // ── General & Baseline Formulations ──
  { id: 'med-1', name: 'Paracetamol 650mg (Dolo 650)', drug_type: 'tablet' },
  { id: 'med-2', name: 'Amoxycillin + Potassium Clavulanate 625mg (Augmentin)', drug_type: 'tablet' },
  { id: 'med-3', name: 'Pantoprazole 40mg (Pan 40)', drug_type: 'tablet' },
  { id: 'med-4', name: 'Cetirizine 10mg (Cetzine)', drug_type: 'tablet' },
  { id: 'med-5', name: 'Azithromycin 500mg (Azee 500)', drug_type: 'tablet' },
  { id: 'med-6', name: 'Metformin 500mg (Glycomet 500)', drug_type: 'tablet' },
  { id: 'med-7', name: 'Telmisartan 40mg (Telma 40)', drug_type: 'tablet' },
  { id: 'med-8', name: 'Amlodipine 5mg (Amlong 5)', drug_type: 'tablet' },
  { id: 'med-9', name: 'Omeprazole 20mg (Omez 20)', drug_type: 'capsule' },
  { id: 'med-10', name: 'Ibuprofen 400mg (Brufen)', drug_type: 'tablet' },
  { id: 'med-11', name: 'Cough Syrup (Ascoril-D 100ml)', drug_type: 'syrup', unit: 'bottle' },
  { id: 'med-12', name: 'Antacid Gel Syrup (Gelusil 200ml)', drug_type: 'syrup', unit: 'bottle' },
  { id: 'med-13', name: 'Inj. Ceftriaxone 1g IV/IM (Monocef 1g)', drug_type: 'injection', unit: 'vial', defaultRoute: 'IV / IM', defaultFrequency: 'bd', defaultDays: 3 },
  { id: 'med-14', name: 'Inj. Emeset (Ondansetron 4mg)', drug_type: 'injection', unit: 'ampoule', defaultRoute: 'IV / IM', defaultFrequency: 'stat', defaultDays: 1 },
  { id: 'med-15', name: 'Inj. Diclofenac 75mg IM (Voveran)', drug_type: 'injection', unit: 'ampoule', defaultRoute: 'IM', defaultFrequency: 'stat', defaultDays: 1 },
  { id: 'med-16', name: 'Multivitamin + Zinc (Becadexamin)', drug_type: 'capsule' },
  { id: 'med-17', name: 'Ciprofloxacin 500mg (Ciplox 500)', drug_type: 'tablet' },
  { id: 'med-18', name: 'Montelukast + Levocetirizine (Montair-LC)', drug_type: 'tablet' },
  { id: 'med-19', name: 'B-Complex with B12 Syrup (Becosules 100ml)', drug_type: 'syrup', unit: 'bottle' },
  { id: 'med-20', name: 'ORS Electrolyte Sachet', drug_type: 'other', unit: 'sachet' },
  { id: 'med-21', name: 'Atorvastatin 10mg (Atorva 10)', drug_type: 'tablet' },
  { id: 'med-22', name: 'Rabeprazole + Domperidone (Razo-D)', drug_type: 'capsule' },
  { id: 'med-23', name: 'Domperidone 10mg (Domstal)', drug_type: 'tablet' },
  { id: 'med-24', name: 'Inj. Tramadol 50mg IM/IV (Tramazac)', drug_type: 'injection', unit: 'ampoule', defaultRoute: 'IV / IM', defaultFrequency: 'stat', defaultDays: 1 },
  { id: 'med-25', name: 'Salbutamol Inhaler (Asthalin 100mcg)', drug_type: 'other', unit: 'inhaler' },

  // ── Painkillers, NSAIDs & Muscle Relaxants ──
  { id: 'med-26', name: 'Aceclofenac 200mg SR', drug_type: 'tablet' },
  { id: 'med-27', name: 'Aceclofenac 100mg + Paracetamol 325mg', drug_type: 'tablet' },
  { id: 'med-28', name: 'Aceclofenac + Paracetamol + Serratiopeptidase', drug_type: 'tablet' },
  { id: 'med-29', name: 'Aceclofenac + Paracetamol + Thiocolchicoside 4mg', drug_type: 'tablet' },
  { id: 'med-30', name: 'Aceclofenac + Paracetamol + Thiocolchicoside 8mg', drug_type: 'tablet' },
  { id: 'med-31', name: 'Diclofenac 100mg SR', drug_type: 'tablet' },
  { id: 'med-32', name: 'Diclofenac 50mg + Paracetamol 325mg', drug_type: 'tablet' },
  { id: 'med-33', name: 'Diclofenac + Paracetamol + Serratiopeptidase', drug_type: 'tablet' },
  { id: 'med-34', name: 'Diclofenac + Paracetamol + Thiocolchicoside 4mg', drug_type: 'tablet' },
  { id: 'med-35', name: 'Diclofenac + Paracetamol + Thiocolchicoside 8mg', drug_type: 'tablet' },
  { id: 'med-36', name: 'Diclofenac + Thiocolchicoside 4mg', drug_type: 'tablet' },
  { id: 'med-37', name: 'Etoricoxib 60mg', drug_type: 'tablet' },
  { id: 'med-38', name: 'Etoricoxib 90mg', drug_type: 'tablet' },
  { id: 'med-39', name: 'Etoricoxib 120mg', drug_type: 'tablet' },
  { id: 'med-40', name: 'Etoricoxib 60mg + Paracetamol 325mg', drug_type: 'tablet' },
  { id: 'med-41', name: 'Etoricoxib 60mg + Thiocolchicoside 4mg', drug_type: 'tablet' },
  { id: 'med-42', name: 'Etoricoxib + Paracetamol + Thiocolchicoside 4mg', drug_type: 'tablet' },
  { id: 'med-43', name: 'Piroxicam 20mg Dispersible Tablet', drug_type: 'tablet' },
  { id: 'med-44', name: 'Ketorolac 10mg Dispersible Tablet', drug_type: 'tablet' },
  { id: 'med-45', name: 'Etodolac 200mg', drug_type: 'tablet' },
  { id: 'med-46', name: 'Etodolac 400mg', drug_type: 'tablet' },
  { id: 'med-47', name: 'Polmacoxib 2mg', drug_type: 'tablet' },
  { id: 'med-48', name: 'Piroxicam 20mg Sublingual Tablet', drug_type: 'tablet' },

  // ── Antacids & Gastric Tablets ──
  { id: 'med-49', name: 'Omeprazole 40mg', drug_type: 'tablet' },
  { id: 'med-50', name: 'Pantoprazole 40mg + Domperidone 30mg SR', drug_type: 'tablet' },
  { id: 'med-51', name: 'Esomeprazole 40mg', drug_type: 'tablet' },
  { id: 'med-52', name: 'Esomeprazole 40mg + Domperidone 30mg SR', drug_type: 'tablet' },
  { id: 'med-53', name: 'Vonoprazan 20mg', drug_type: 'tablet' },
  { id: 'med-54', name: 'Omeprazole + Itopride', drug_type: 'tablet' },
  { id: 'med-55', name: 'Omeprazole + Levosulpiride', drug_type: 'tablet' },

  // ── Nerve / Neuropathic Formulations ──
  { id: 'med-56', name: 'Gabaneuron 100mg (Gabapentin 100mg + Methylcobalamin)', drug_type: 'tablet' },
  { id: 'med-57', name: 'Gabapentin 200mg', drug_type: 'tablet' },
  { id: 'med-58', name: 'Gabaneuron 300mg (Gabapentin 300mg + Methylcobalamin)', drug_type: 'tablet' },
  { id: 'med-59', name: 'Gabaneuron NT 400mg (Gabapentin 400mg + Nortriptyline 10mg)', drug_type: 'tablet' },
  { id: 'med-60', name: 'Gabaneuron SR 600mg (Gabapentin 600mg SR + Methylcobalamin)', drug_type: 'tablet' },
  { id: 'med-61', name: 'Gabaneuron NT 100mg (Gabapentin 100mg + Nortriptyline 10mg)', drug_type: 'tablet' },
  { id: 'med-62', name: 'Gabaneuron NT 300mg (Gabapentin 300mg + Nortriptyline 10mg)', drug_type: 'tablet' },
  { id: 'med-63', name: 'Pregabalin 50mg + Nortriptyline 10mg', drug_type: 'tablet' },
  { id: 'med-64', name: 'Pregabalin 75mg + Nortriptyline 10mg', drug_type: 'tablet' },
  { id: 'med-65', name: 'Pregabalin 75mg + Methylcobalamin 1500mcg', drug_type: 'tablet' },
  { id: 'med-66', name: 'Amitriptyline 10mg', drug_type: 'tablet' },
  { id: 'med-67', name: 'Duloxetine 20mg', drug_type: 'tablet' },
  { id: 'med-68', name: 'Methylcobalamin 1500mcg + Multivitamins', drug_type: 'tablet' },

  // ── Steroids (Standard Oral Strengths) ──
  { id: 'med-69', name: 'Defcort 6mg (Deflazacort)', drug_type: 'tablet' },
  { id: 'med-70', name: 'Defcort 12mg (Deflazacort)', drug_type: 'tablet' },
  { id: 'med-71', name: 'Defcort 30mg (Deflazacort)', drug_type: 'tablet' },
  { id: 'med-72', name: 'Methylprednisolone 4mg', drug_type: 'tablet' },
  { id: 'med-73', name: 'Methylprednisolone 8mg', drug_type: 'tablet' },
  { id: 'med-74', name: 'Methylprednisolone 16mg', drug_type: 'tablet' },
  { id: 'med-75', name: 'Methylprednisolone 32mg', drug_type: 'tablet' },

  // ── Injections (Pain, Gastro, Emergency) ──
  { id: 'med-76', name: 'Inj. Paracetamol 1g IV Infusion (100ml)', drug_type: 'injection', unit: 'infusion', defaultRoute: 'IV Infusion', defaultFrequency: 'stat', defaultDays: 1 },
  { id: 'med-77', name: 'Inj. Ibugesic (Ibuprofen IV)', drug_type: 'injection', unit: 'vial', defaultRoute: 'IV Infusion', defaultFrequency: 'stat', defaultDays: 1 },
  { id: 'med-78', name: 'Inj. Diclofenac 2 Ampoules (150mg) in 100ml NS', drug_type: 'injection', unit: 'infusion', defaultRoute: 'Slow IV Infusion', defaultFrequency: 'stat', defaultDays: 1 },
  { id: 'med-79', name: 'Inj. Drotin 40mg (Drotaverine) in 100ml NS', drug_type: 'injection', unit: 'infusion', defaultRoute: 'Slow IV Infusion', defaultFrequency: 'stat', defaultDays: 1 },
  { id: 'med-80', name: 'Inj. Dexona (Dexamethasone 4mg/ml) in Dilution IV', drug_type: 'injection', unit: 'ampoule', defaultRoute: 'IV (Diluted)', defaultFrequency: 'stat', defaultDays: 1 },
  { id: 'med-81', name: 'Inj. Diclofenac 75mg IV in 100ml NS Slow Infusion', drug_type: 'injection', unit: 'infusion', defaultRoute: 'Slow IV Infusion', defaultFrequency: 'stat', defaultDays: 1 },
  { id: 'med-82', name: 'Inj. Ketorolac 30mg IM', drug_type: 'injection', unit: 'ampoule', defaultRoute: 'IM', defaultFrequency: 'stat', defaultDays: 1 },
  { id: 'med-83', name: 'Inj. Piroxicam 20mg IM', drug_type: 'injection', unit: 'ampoule', defaultRoute: 'IM', defaultFrequency: 'stat', defaultDays: 1 },
  { id: 'med-84', name: 'Inj. Pantop 40mg IV (Pantoprazole)', drug_type: 'injection', unit: 'vial', defaultRoute: 'IV', defaultFrequency: 'od', defaultDays: 1 },
  { id: 'med-85', name: 'Inj. Perinorm 10mg (Metoclopramide)', drug_type: 'injection', unit: 'ampoule', defaultRoute: 'IV / IM', defaultFrequency: 'stat', defaultDays: 1 },
  { id: 'med-86', name: 'Inj. Hydrocort 100mg (Hydrocortisone)', drug_type: 'injection', unit: 'vial', defaultRoute: 'IV / IM', defaultFrequency: 'stat', defaultDays: 1 },
  { id: 'med-87', name: 'Inj. Deriphylline (Etofylline + Theophylline)', drug_type: 'injection', unit: 'ampoule', defaultRoute: 'IV / IM', defaultFrequency: 'stat', defaultDays: 1 },
  { id: 'med-88', name: 'Inj. Lasix 20mg (Furosemide)', drug_type: 'injection', unit: 'ampoule', defaultRoute: 'IV / IM', defaultFrequency: 'stat', defaultDays: 1 },
  { id: 'med-89', name: 'Inj. Avcort 40mg (Triamcinolone Acetonide)', drug_type: 'injection', unit: 'vial', defaultRoute: 'IM / Intra-articular', defaultFrequency: 'stat', defaultDays: 1 },
  { id: 'med-90', name: 'Inj. Clonidine 150mcg', drug_type: 'injection', unit: 'ampoule', defaultRoute: 'IV / IM', defaultFrequency: 'stat', defaultDays: 1 },

  // ── Antibiotics (Tablets) ──
  { id: 'med-91', name: 'Linezolid 600mg', drug_type: 'tablet' },
  { id: 'med-92', name: 'Cefixime 200mg', drug_type: 'tablet' },
  { id: 'med-93', name: 'Faropenem 200mg', drug_type: 'tablet' },
  { id: 'med-94', name: 'Ofloxacin 200mg', drug_type: 'tablet' },
  { id: 'med-95', name: 'Metrogyl 400mg (Metronidazole)', drug_type: 'tablet' },
  { id: 'med-96', name: 'Ciprofloxacin + Ornidazole', drug_type: 'tablet' },
  { id: 'med-97', name: 'Ofloxacin + Ornidazole', drug_type: 'tablet' },
  { id: 'med-98', name: 'Levofloxacin 500mg', drug_type: 'tablet' },
  { id: 'med-99', name: 'Levofloxacin + Ornidazole', drug_type: 'tablet' },
  { id: 'med-100', name: 'Doxycycline 100mg', drug_type: 'tablet' },
  { id: 'med-101', name: 'Cefuroxime 500mg', drug_type: 'tablet' },

  // ── Antibiotics (Injections) ──
  { id: 'med-102', name: 'Inj. Ceftriaxone 1g + Sulbactam 500mg IV', drug_type: 'injection', unit: 'vial', defaultRoute: 'IV / IM', defaultFrequency: 'bd', defaultDays: 3 },
  { id: 'med-103', name: 'Inj. Gentamicin 80mg IV/IM', drug_type: 'injection', unit: 'ampoule', defaultRoute: 'IV / IM', defaultFrequency: 'bd', defaultDays: 3 },
  { id: 'med-104', name: 'Inj. Amicin 500mg (Amikacin)', drug_type: 'injection', unit: 'vial', defaultRoute: 'IV / IM', defaultFrequency: 'bd', defaultDays: 3 },
  { id: 'med-105', name: 'Inj. Metrogyl 500mg IV (Metronidazole 100ml)', drug_type: 'injection', unit: 'infusion', defaultRoute: 'IV Infusion', defaultFrequency: 'tds', defaultDays: 3 },
  { id: 'med-106', name: 'Inj. Ofloxacin 200mg IV (100ml)', drug_type: 'injection', unit: 'infusion', defaultRoute: 'IV Infusion', defaultFrequency: 'bd', defaultDays: 3 },
  { id: 'med-107', name: 'Inj. Linezolid 600mg IV (300ml)', drug_type: 'injection', unit: 'infusion', defaultRoute: 'IV Infusion', defaultFrequency: 'bd', defaultDays: 3 },
  { id: 'med-108', name: 'Inj. Piperacillin + Tazobactam 4.5g IV', drug_type: 'injection', unit: 'vial', defaultRoute: 'IV Infusion', defaultFrequency: 'tds', defaultDays: 3 },
  { id: 'med-109', name: 'Inj. Vancomycin 1g IV', drug_type: 'injection', unit: 'vial', defaultRoute: 'Slow IV Infusion', defaultFrequency: 'bd', defaultDays: 3 },
  { id: 'med-110', name: 'Inj. Meropenem 1g IV', drug_type: 'injection', unit: 'vial', defaultRoute: 'IV', defaultFrequency: 'tds', defaultDays: 3 },
  { id: 'med-111', name: 'Inj. Imipenem + Cilastatin 500mg IV', drug_type: 'injection', unit: 'vial', defaultRoute: 'IV Infusion', defaultFrequency: 'tds', defaultDays: 3 },
  { id: 'med-112', name: 'Inj. Ertapenem 1g IV/IM', drug_type: 'injection', unit: 'vial', defaultRoute: 'IV / IM', defaultFrequency: 'od', defaultDays: 3 },
  { id: 'med-113', name: 'Inj. Tigecycline 50mg IV', drug_type: 'injection', unit: 'vial', defaultRoute: 'IV Infusion', defaultFrequency: 'bd', defaultDays: 3 },
  { id: 'med-114', name: 'Inj. Teicoplanin 400mg IV/IM', drug_type: 'injection', unit: 'vial', defaultRoute: 'IV / IM', defaultFrequency: 'od', defaultDays: 3 },

  // ── Syrups ──
  { id: 'med-115', name: 'Syrup Heraft', drug_type: 'syrup', unit: 'bottle' },
  { id: 'med-116', name: 'Syrup Ranidom Raft', drug_type: 'syrup', unit: 'bottle' },
  { id: 'med-117', name: 'Syrup Neeri', drug_type: 'syrup', unit: 'bottle' },
  { id: 'med-118', name: 'Syrup Ambroxol + Terbutaline + Guaiphenesin', drug_type: 'syrup', unit: 'bottle' },
  { id: 'med-119', name: 'Syrup Dextromethorphan + Chlorpheniramine Maleate + Phenylephrine', drug_type: 'syrup', unit: 'bottle' },

  // ── Anti-Allergic / Emergency SOS ──
  { id: 'med-120', name: 'Tab. Avil 25mg (Pheniramine Maleate)', drug_type: 'tablet' },
];
