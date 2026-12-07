export const CLINIC_BRANDING = {
  hospitalName: 'RADHAKRISHNA HOSPITAL',
  subtitle: '24 X 7 MATERNITY & EMERGENCY TRAUMA CARE',
  address:
    'Ward No. 10, N.R. Extension, Behind Municipal Park, Near Sri Rama Mandira, CHINTAMANI-563 125',
  email: 'radhakrishnahospital9@gmail.com',
  phone: '8618543336',
  opdTimingsKannada: 'ಬೆಳಗ್ಗೆ : 9-30 ರಿಂದ 2-30 ರವರೆಗೆ   ಸಂಜೆ 5-00 ರಿಂದ 8-00 ರವರೆಗೆ',
  cashlessTitle: 'HEALTH INSURANCE - CASHLESS FACILITY AVAILABLE',
  schemeLine: 'YESHASVINI SCHEME AVAILABLE',
  consultants: [
    {
      name: 'Dr. Pruthveesh .R',
      qualification: 'M.B.B.S, M.S. (Ortho)',
      specialization: 'Trauma & Joint Replacement Surgeon',
      regNumber: 'KMC No.: 76483',
    },
    {
      name: 'Dr. Sneha .S',
      qualification: "M.B.B.S, DGO, DNB, DMA'S FMAS",
      specialization: 'Obstetrician & Gynaecologist',
      regNumber: 'KMC No.: 90896',
    },
  ],
} as const;

const LEGACY_SUBTITLES = new Set([
  'multispeciality care',
  'radha krishna multispeciality care',
  'multispecialty care',
]);

const LEGACY_ADDRESSES = new Set([
  'main road, hospital circle',
  'ward no. 10, near rama mandir road, nr extension, chintamani, karnataka',
  'ward no. 10, nr extension, chintamani',
]);

/**
 * Resolves hospital letterhead fields cleanly, upgrading legacy placeholder defaults
 * to the clinic's official Chintamani address, contact details, and tagline while
 * preserving explicit future admin overrides.
 */
export function resolveClinicBranding(
  settings?: {
    hospital_name?: string | null;
    prescription_header?: string | null;
    address?: string | null;
    phone?: string | null;
    email?: string | null;
  } | null
) {
  const rawName = settings?.hospital_name?.trim();
  const rawSub = settings?.prescription_header?.trim();
  const rawAddr = settings?.address?.trim();
  const rawPhone = settings?.phone?.trim();
  const rawEmail = settings?.email?.trim();

  return {
    hospitalName: rawName || CLINIC_BRANDING.hospitalName,
    subtitle:
      !rawSub || LEGACY_SUBTITLES.has(rawSub.toLowerCase())
        ? CLINIC_BRANDING.subtitle
        : rawSub,
    address:
      !rawAddr || LEGACY_ADDRESSES.has(rawAddr.toLowerCase())
        ? CLINIC_BRANDING.address
        : rawAddr,
    phone: rawPhone || CLINIC_BRANDING.phone,
    email: rawEmail || CLINIC_BRANDING.email,
  };
}
