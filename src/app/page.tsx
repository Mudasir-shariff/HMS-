'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Stethoscope, FileText, ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { Card, Button } from '@/components/ui';
import { PageHeader } from '@/components/layout';
import { useAuth } from '@/lib/auth/context';

export default function HomePage() {
  const { user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (user?.role === 'doctor') {
      router.replace('/doctor');
    }
  }, [user, router]);

  if (!user) return null;

  return (
    <>
      <PageHeader
        title={`Welcome, ${user.fullName}`}
        subtitle={`DOCTOR PORTAL · ${
          user.specialization ? `${user.specialization} · ` : ''
        }Radha Krishna HMS`}
        action={
          <Link href="/doctor">
            <Button icon={<ArrowRight size={16} />}>Open Doctor Portal</Button>
          </Link>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Link href="/doctor">
          <Card className="hover:border-[var(--green-700)] transition-all cursor-pointer h-full flex flex-col justify-between group">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <div className="h-10 w-10 rounded-lg flex items-center justify-center shrink-0 bg-[var(--success-bg)] text-[var(--success)]">
                  <Stethoscope size={20} />
                </div>
                <h4 className="font-semibold text-sm text-[var(--text-strong)] group-hover:text-[var(--green-900)]">
                  Doctor Consultation Portal
                </h4>
              </div>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                Register patients, manage daily consultations, and view completed visits.
              </p>
            </div>
            <div className="flex items-center text-xs font-semibold text-[var(--green-700)] mt-4">
              <span>Open Queue</span>
              <ArrowRight size={14} className="ml-1 group-hover:translate-x-1 transition-transform" />
            </div>
          </Card>
        </Link>

        <Link href="/doctor/prescribe">
          <Card className="hover:border-[var(--green-700)] transition-all cursor-pointer h-full flex flex-col justify-between group">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <div className="h-10 w-10 rounded-lg flex items-center justify-center shrink-0 bg-[var(--sage-100)] text-[var(--green-700)]">
                  <FileText size={20} />
                </div>
                <h4 className="font-semibold text-sm text-[var(--text-strong)] group-hover:text-[var(--green-900)]">
                  Prescription Pad
                </h4>
              </div>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                Quickly enter patient details, diagnosis, medications, and print OPD sheets.
              </p>
            </div>
            <div className="flex items-center text-xs font-semibold text-[var(--green-700)] mt-4">
              <span>Write Prescription</span>
              <ArrowRight size={14} className="ml-1 group-hover:translate-x-1 transition-transform" />
            </div>
          </Card>
        </Link>
      </div>
    </>
  );
}
