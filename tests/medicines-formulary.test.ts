import { describe, it, expect } from 'vitest';
import { CLINICAL_MEDICINES } from '../src/lib/data/medicines';

describe('Clinical Medicines Formulary', () => {
  it('contains unique medicine IDs and names with no duplicates', () => {
    const ids = new Set(CLINICAL_MEDICINES.map((m) => m.id));
    const names = new Set(CLINICAL_MEDICINES.map((m) => m.name.toLowerCase()));
    expect(ids.size).toBe(CLINICAL_MEDICINES.length);
    expect(names.size).toBe(CLINICAL_MEDICINES.length);
  });

  it('includes all required categories: NSAIDs, Antacids, Neuropathy, Steroids, Injections, Antibiotics, and Syrups', () => {
    const allNames = CLINICAL_MEDICINES.map((m) => m.name.toLowerCase());

    const requiredKeywords = [
      'aceclofenac 200mg',
      'aceclofenac + paracetamol + thiocolchicoside 8mg',
      'etoricoxib 120mg',
      'polmacoxib 2mg',
      'piroxicam 20mg sublingual',
      'vonoprazan 20mg',
      'omeprazole + levosulpiride',
      'gabaneuron sr 600mg',
      'gabaneuron nt 300mg',
      'pregabalin 75mg + nortriptyline',
      'defcort 30mg',
      'methylprednisolone 16mg',
      'inj. diclofenac 2 ampoules (150mg) in 100ml ns',
      'inj. dexona (dexamethasone 4mg/ml) in dilution iv',
      'inj. avcort 40mg',
      'inj. clonidine 150mcg',
      'linezolid 600mg',
      'faropenem 200mg',
      'inj. piperacillin + tazobactam 4.5g',
      'inj. meropenem 1g',
      'inj. teicoplanin 400mg',
      'syrup heraft',
      'syrup ranidom raft',
      'syrup neeri',
      'syrup dextromethorphan + chlorpheniramine maleate + phenylephrine',
    ];

    for (const kw of requiredKeywords) {
      expect(allNames.some((n) => n.includes(kw))).toBe(true);
    }
  });
});
