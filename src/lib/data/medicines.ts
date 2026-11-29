/**
 * Standard Clinical Medication Formulary
 * Complete OPD & IP clinical medicines catalog for doctor prescribing
 */

export interface ClinicalMedicine {
  id: string;
  name: string;
  drug_type: 'tablet' | 'capsule' | 'syrup' | 'injection' | 'other';
  unit?: string;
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
  { id: 'med-11', name: 'Cough Syrup (Ascoril-D 100ml)', drug_type: 'syrup' },
  { id: 'med-12', name: 'Antacid Gel Syrup (Gelusil 200ml)', drug_type: 'syrup' },
  { id: 'med-13', name: 'Inj. Ceftriaxone 1g IV/IM (Monocef 1g)', drug_type: 'injection', unit: 'vial' },
  { id: 'med-14', name: 'Inj. Emeset (Ondansetron 4mg)', drug_type: 'injection', unit: 'ampoule' },
  { id: 'med-15', name: 'Inj. Diclofenac 75mg (Voveran)', drug_type: 'injection', unit: 'ampoule' },
  { id: 'med-16', name: 'Multivitamin + Zinc (Becadexamin)', drug_type: 'capsule' },
  { id: 'med-17', name: 'Ciprofloxacin 500mg (Ciplox 500)', drug_type: 'tablet' },
  { id: 'med-18', name: 'Montelukast + Levocetirizine (Montair-LC)', drug_type: 'tablet' },
  { id: 'med-19', name: 'B-Complex with B12 Syrup (Becosules 100ml)', drug_type: 'syrup' },
  { id: 'med-20', name: 'ORS Electrolyte Sachet', drug_type: 'other', unit: 'sachet' },
  { id: 'med-21', name: 'Atorvastatin 10mg (Atorva 10)', drug_type: 'tablet' },
  { id: 'med-22', name: 'Rabeprazole + Domperidone (Razo-D)', drug_type: 'capsule' },
  { id: 'med-23', name: 'Domperidone 10mg (Domstal)', drug_type: 'tablet' },
  { id: 'med-24', name: 'Inj. Tramadol 50mg (Tramazac)', drug_type: 'injection', unit: 'ampoule' },
  { id: 'med-25', name: 'Salbutamol Inhaler (Asthalin 100mcg)', drug_type: 'other', unit: 'inhaler' },

  // ── Painkillers, NSAIDs & Muscle Relaxants ──
  { id: 'med-26', name: 'Aceclofenac 200mg', drug_type: 'tablet' },
  { id: 'med-27', name: 'Aceclofenac + Paracetamol', drug_type: 'tablet' },
  { id: 'med-28', name: 'Aceclofenac + Paracetamol + Serratiopeptidase', drug_type: 'tablet' },
  { id: 'med-29', name: 'Aceclofenac + Paracetamol + Thiocolchicoside 4mg', drug_type: 'tablet' },
  { id: 'med-30', name: 'Aceclofenac + Paracetamol + Thiocolchicoside 8mg', drug_type: 'tablet' },
  { id: 'med-31', name: 'Diclofenac 100mg', drug_type: 'tablet' },
  { id: 'med-32', name: 'Diclofenac + Paracetamol', drug_type: 'tablet' },
  { id: 'med-33', name: 'Diclofenac + Paracetamol + Serratiopeptidase', drug_type: 'tablet' },
  { id: 'med-34', name: 'Diclofenac + Paracetamol + Thiocolchicoside 4mg', drug_type: 'tablet' },
  { id: 'med-35', name: 'Diclofenac + Paracetamol + Thiocolchicoside 8mg', drug_type: 'tablet' },
  { id: 'med-36', name: 'Diclofenac + Thiocolchicoside 4mg', drug_type: 'tablet' },
  { id: 'med-37', name: 'Etoricoxib 60mg', drug_type: 'tablet' },
  { id: 'med-38', name: 'Etoricoxib 90mg', drug_type: 'tablet' },
  { id: 'med-39', name: 'Etoricoxib 120mg', drug_type: 'tablet' },
  { id: 'med-40', name: 'Etoricoxib + Paracetamol', drug_type: 'tablet' },
  { id: 'med-41', name: 'Etoricoxib + Thiocolchicoside', drug_type: 'tablet' },
  { id: 'med-42', name: 'Etoricoxib + Paracetamol + Thiocolchicoside 4mg', drug_type: 'tablet' },
  { id: 'med-43', name: 'Piroxicam Dispersible Tablet', drug_type: 'tablet' },
  { id: 'med-44', name: 'Ketorolac Dispersible Tablet', drug_type: 'tablet' },
  { id: 'med-45', name: 'Etodolac 200mg', drug_type: 'tablet' },
  { id: 'med-46', name: 'Etodolac 400mg', drug_type: 'tablet' },
  { id: 'med-47', name: 'Pulmocoxib (Polmacoxib) 2mg', drug_type: 'tablet' },
  { id: 'med-48', name: 'Piroxicam Sublingual Tablet', drug_type: 'tablet' },

  // ── Antacids & Gastric Tablets ──
  { id: 'med-49', name: 'Omeprazole 40mg', drug_type: 'tablet' },
  { id: 'med-50', name: 'Pantoprazole + Domperidone', drug_type: 'tablet' },
  { id: 'med-51', name: 'Esomeprazole 40mg', drug_type: 'tablet' },
  { id: 'med-52', name: 'Esomeprazole + Domperidone', drug_type: 'tablet' },
  { id: 'med-53', name: 'Vonoprazan 20mg (Vonoprazone)', drug_type: 'tablet' },
  { id: 'med-54', name: 'Omeprazole + Itopride', drug_type: 'tablet' },
  { id: 'med-55', name: 'Omeprazole + Levosulpiride', drug_type: 'tablet' },

  // ── Nerve / Neuropathic Formulations ──
  { id: 'med-56', name: 'Gabaneuron 100mg', drug_type: 'tablet' },
  { id: 'med-57', name: 'Gabaneuron 200mg', drug_type: 'tablet' },
  { id: 'med-58', name: 'Gabaneuron 300mg', drug_type: 'tablet' },
  { id: 'med-59', name: 'Gabaneuron 400mg', drug_type: 'tablet' },
  { id: 'med-60', name: 'Gabaneuron 600mg', drug_type: 'tablet' },
  { id: 'med-61', name: 'Gabaneuron 100mg + Nortriptyline 10mg', drug_type: 'tablet' },
  { id: 'med-62', name: 'Gabaneuron 200mg + Nortriptyline 10mg', drug_type: 'tablet' },
  { id: 'med-63', name: 'Pregabalin 50mg + Nortriptyline', drug_type: 'tablet' },
  { id: 'med-64', name: 'Pregabalin 75mg + Nortriptyline', drug_type: 'tablet' },
  { id: 'med-65', name: 'Pregabalin + Methylcobalamin', drug_type: 'tablet' },
  { id: 'med-66', name: 'Amitriptyline 10mg', drug_type: 'tablet' },
  { id: 'med-67', name: 'Duloxetine 20mg', drug_type: 'tablet' },
  { id: 'med-68', name: 'Methylcobalamin + Multivitamins', drug_type: 'tablet' },

  // ── Steroids ──
  { id: 'med-69', name: 'Defcort 6mg (Deflazacort)', drug_type: 'tablet' },
  { id: 'med-70', name: 'Defcort 12mg (Deflazacort)', drug_type: 'tablet' },
  { id: 'med-71', name: 'Defcort 30mg (Deflazacort)', drug_type: 'tablet' },
  { id: 'med-72', name: 'Methylprednisolone 8mg', drug_type: 'tablet' },
  { id: 'med-73', name: 'Methylprednisolone 10mg', drug_type: 'tablet' },
  { id: 'med-74', name: 'Methylprednisolone 16mg', drug_type: 'tablet' },
  { id: 'med-75', name: 'Methylprednisolone 30mg', drug_type: 'tablet' },

  // ── Injections (Pain, Gastro, Emergency) ──
  { id: 'med-76', name: 'Inj. Paracetamol', drug_type: 'injection', unit: 'vial' },
  { id: 'med-77', name: 'Inj. Ibugesic', drug_type: 'injection', unit: 'vial' },
  { id: 'med-78', name: 'Inj. Diclofenac 2 Ampoules in 100ml NS', drug_type: 'injection', unit: 'infusion' },
  { id: 'med-79', name: 'Inj. Drotin in 100ml NS', drug_type: 'injection', unit: 'infusion' },
  { id: 'med-80', name: 'Inj. Dexona 2mg in Dilution IV', drug_type: 'injection', unit: 'ampoule' },
  { id: 'med-81', name: 'Inj. Diclofenac IV in Dilution Slow Infusion', drug_type: 'injection', unit: 'infusion' },
  { id: 'med-82', name: 'Inj. Ketorolac IM', drug_type: 'injection', unit: 'ampoule' },
  { id: 'med-83', name: 'Inj. Piroxicam IM', drug_type: 'injection', unit: 'ampoule' },
  { id: 'med-84', name: 'Inj. Pantop IV (Pantoprazole)', drug_type: 'injection', unit: 'vial' },
  { id: 'med-85', name: 'Inj. Perinorm (Metoclopramide)', drug_type: 'injection', unit: 'ampoule' },
  { id: 'med-86', name: 'Inj. Hydrocort (Hydrocortisone)', drug_type: 'injection', unit: 'vial' },
  { id: 'med-87', name: 'Inj. Deriphylline', drug_type: 'injection', unit: 'ampoule' },
  { id: 'med-88', name: 'Inj. Lasix (Furosemide)', drug_type: 'injection', unit: 'ampoule' },
  { id: 'med-89', name: 'Inj. Avycort', drug_type: 'injection', unit: 'vial' },
  { id: 'med-90', name: 'Inj. Clonidine', drug_type: 'injection', unit: 'ampoule' },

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
  { id: 'med-102', name: 'Inj. Ceftriaxone + Sulbactam', drug_type: 'injection', unit: 'vial' },
  { id: 'med-103', name: 'Inj. Gentamicin', drug_type: 'injection', unit: 'ampoule' },
  { id: 'med-104', name: 'Inj. Amicin (Amikacin)', drug_type: 'injection', unit: 'vial' },
  { id: 'med-105', name: 'Inj. Metrogyl IV (Metronidazole)', drug_type: 'injection', unit: 'infusion' },
  { id: 'med-106', name: 'Inj. Ofloxacin IV', drug_type: 'injection', unit: 'infusion' },
  { id: 'med-107', name: 'Inj. Linezolid IV', drug_type: 'injection', unit: 'infusion' },
  { id: 'med-108', name: 'Inj. Piperacillin + Tazobactam', drug_type: 'injection', unit: 'vial' },
  { id: 'med-109', name: 'Inj. Vancomycin', drug_type: 'injection', unit: 'vial' },
  { id: 'med-110', name: 'Inj. Meropenem', drug_type: 'injection', unit: 'vial' },
  { id: 'med-111', name: 'Inj. Imipenem', drug_type: 'injection', unit: 'vial' },
  { id: 'med-112', name: 'Inj. Ertapenem', drug_type: 'injection', unit: 'vial' },
  { id: 'med-113', name: 'Inj. Tigecycline', drug_type: 'injection', unit: 'vial' },
  { id: 'med-114', name: 'Inj. Teicoplanin 400mg', drug_type: 'injection', unit: 'vial' },

  // ── Syrups ──
  { id: 'med-115', name: 'Syrup Heraft', drug_type: 'syrup', unit: 'bottle' },
  { id: 'med-116', name: 'Syrup Ranidom Raft', drug_type: 'syrup', unit: 'bottle' },
  { id: 'med-117', name: 'Syrup Neeri', drug_type: 'syrup', unit: 'bottle' },
  { id: 'med-118', name: 'Syrup Ambroxol + Terbutaline + Guaiphenesin', drug_type: 'syrup', unit: 'bottle' },
  { id: 'med-119', name: 'Syrup Dextromethorphan + Chlorpheniramine Maleate + Phenylephrine', drug_type: 'syrup', unit: 'bottle' },

  // ── Anti-Allergic / Emergency SOS ──
  { id: 'med-120', name: 'Tab. Avil 25mg (Pheniramine Maleate)', drug_type: 'tablet' },
];
