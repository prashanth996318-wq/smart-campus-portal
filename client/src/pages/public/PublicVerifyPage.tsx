import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react';
import { credentialService } from '@/services/credentialService';
import { BrandMark } from '@/components/ui/BrandMark';

const OUTCOME_UI: Record<
  string,
  { label: string; cls: string; Icon: typeof CheckCircle2 }
> = {
  valid: {
    label: 'VALID CREDENTIAL',
    cls: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300',
    Icon: CheckCircle2,
  },
  expired: {
    label: 'EXPIRED',
    cls: 'border-amber-400/50 bg-amber-500/15 text-amber-300',
    Icon: AlertTriangle,
  },
  revoked: {
    label: 'REVOKED',
    cls: 'border-rose-400/50 bg-rose-500/15 text-rose-300',
    Icon: XCircle,
  },
  superseded: {
    label: 'SUPERSEDED',
    cls: 'border-amber-400/50 bg-amber-500/15 text-amber-300',
    Icon: ShieldAlert,
  },
  not_found: {
    label: 'NOT FOUND',
    cls: 'border-rose-400/50 bg-rose-500/15 text-rose-300',
    Icon: XCircle,
  },
};

export function PublicVerifyPage({ type }: { type: 'student-id' | 'certificate' }) {
  const { verificationId = '' } = useParams();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    credentialService
      .verifyPublic(type, verificationId)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) {
          setData(
            err?.response?.data?.data || {
              outcome: 'not_found',
              message: 'Credential record not found or invalid verification identifier.',
            }
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [type, verificationId]);

  const outcome = data?.outcome || 'not_found';
  const ui = OUTCOME_UI[outcome] || OUTCOME_UI.not_found;
  const OutcomeIcon = ui.Icon;

  return (
    <div className="bg-cosmic-radial flex min-h-screen flex-col items-center justify-center px-4 py-10 text-slate-100">
      <div className="mb-6">
        <BrandMark />
      </div>

      <main className="w-full max-w-lg rounded-3xl border border-cyan-400/40 bg-[#060d20] p-6 shadow-2xl sm:p-8">
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-cyan-300" />
            <h1 className="font-display text-base font-bold text-white">
              {type === 'student-id' ? 'Student ID Verification' : 'Certificate Verification'}
            </h1>
          </div>
          {data?.isDemo && (
            <span className="rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
              DEMO
            </span>
          )}
        </div>

        {loading ? (
          <p className="py-10 text-center font-mono text-xs text-cyan-300">
            Verifying credential against live database...
          </p>
        ) : (
          <div className="mt-5 space-y-4">
            <div className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 ${ui.cls}`}>
              <OutcomeIcon className="h-5 w-5 shrink-0" />
              <span className="font-display text-sm font-bold tracking-wide">{ui.label}</span>
            </div>

            {outcome === 'not_found' ? (
              <p className="text-xs leading-relaxed text-slate-300">
                {data?.message || 'No matching credential record was found.'}
              </p>
            ) : type === 'student-id' ? (
              <dl className="grid grid-cols-1 gap-2.5 rounded-2xl border border-slate-800 bg-[#091128] p-4 text-xs sm:grid-cols-2">
                <div>
                  <dt className="font-mono text-[10px] uppercase text-slate-400">Institution</dt>
                  <dd className="mt-0.5 font-semibold text-white">{data.institutionName}</dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase text-slate-400">Card Number</dt>
                  <dd className="mt-0.5 font-mono text-cyan-300">{data.cardNumber} (v{data.version})</dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase text-slate-400">Student Name</dt>
                  <dd className="mt-0.5 font-semibold text-white">{data.studentName}</dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase text-slate-400">Registration No</dt>
                  <dd className="mt-0.5 font-mono text-slate-200">{data.registrationNo}</dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase text-slate-400">Department</dt>
                  <dd className="mt-0.5 text-slate-200">{data.departmentName}</dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase text-slate-400">Programme / Year</dt>
                  <dd className="mt-0.5 text-slate-200">{data.programme} • {data.academicYear}</dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase text-slate-400">Issued</dt>
                  <dd className="mt-0.5 text-slate-300">{new Date(data.issuedAt).toLocaleDateString()}</dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase text-slate-400">Expires</dt>
                  <dd className="mt-0.5 text-slate-300">{new Date(data.expiresAt).toLocaleDateString()}</dd>
                </div>
              </dl>
            ) : (
              <dl className="grid grid-cols-1 gap-2.5 rounded-2xl border border-slate-800 bg-[#091128] p-4 text-xs sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <dt className="font-mono text-[10px] uppercase text-slate-400">Certificate Title</dt>
                  <dd className="mt-0.5 font-display text-sm font-bold text-white">{data.title}</dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase text-slate-400">Recipient</dt>
                  <dd className="mt-0.5 font-semibold text-cyan-200">{data.recipientName}</dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase text-slate-400">Certificate No</dt>
                  <dd className="mt-0.5 font-mono text-slate-200">{data.certificateNumber}</dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase text-slate-400">Department</dt>
                  <dd className="mt-0.5 text-slate-200">{data.departmentName}</dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase text-slate-400">Issued On</dt>
                  <dd className="mt-0.5 text-slate-300">{new Date(data.issuedAt).toLocaleDateString()}</dd>
                </div>
              </dl>
            )}

            {data?.disclaimer && (
              <p className="text-[11px] leading-relaxed text-slate-400">{data.disclaimer}</p>
            )}

            <div className="pt-2 text-center">
              <Link to="/" className="text-xs font-medium text-cyan-300 hover:underline">
                ← Return to Smart Campus
              </Link>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
