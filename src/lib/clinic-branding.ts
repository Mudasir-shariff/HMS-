export const CLINIC_BRANDING = {
  hospitalName: 'RADHAKRISHNA HOSPITAL',
  subtitle: '24 X 7 MATERNITY & EMERGENCY TRAUMA CARE',
  address:
    'Ward No 10, N.R. Extension, Behind Municipal Park, Near Sri Rama Mandira, CHINTAMANI',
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
  '123, healthcare road, bengaluru, karnataka 560001',
]);

const LEGACY_PHONES = new Set([
  '080-23456789',
  '08023456789',
  '+91 8154 252222',
  '8154252222',
]);

const LEGACY_EMAILS = new Set([
  'contact@radhakrishnahospital.com',
  'privacy@radhakrishnahospital.com',
]);

/**
 * Resolves hospital letterhead fields cleanly, upgrading legacy placeholder defaults
 * (such as seeded Bengaluru placeholder strings) to the clinic's official Chintamani
 * address, contact details, and tagline while preserving explicit future admin overrides.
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

  const isLegacyAddr =
    !rawAddr ||
    LEGACY_ADDRESSES.has(rawAddr.toLowerCase()) ||
    /healthcare\s*road|bengaluru|bangalore|560001|rama\s*mandir\s*road/i.test(rawAddr);

  const normalizedPhone = rawPhone?.replace(/\s+/g, ' ').toLowerCase() || '';
  const isLegacyPhone = !rawPhone || LEGACY_PHONES.has(normalizedPhone);
  const isLegacyEmail = !rawEmail || LEGACY_EMAILS.has(rawEmail.toLowerCase());

  return {
    hospitalName: rawName || CLINIC_BRANDING.hospitalName,
    subtitle:
      !rawSub || LEGACY_SUBTITLES.has(rawSub.toLowerCase())
        ? CLINIC_BRANDING.subtitle
        : rawSub,
    address: isLegacyAddr ? CLINIC_BRANDING.address : rawAddr,
    phone: isLegacyPhone ? CLINIC_BRANDING.phone : rawPhone,
    email: isLegacyEmail ? CLINIC_BRANDING.email : rawEmail,
  };
}
