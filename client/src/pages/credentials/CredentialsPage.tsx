import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  Award,
  BadgeCheck,
  Download,
  ExternalLink,
  FlipHorizontal,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldOff,
} from 'lucide-react';
import { AppShell } from '@/layouts/AppShell';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/context/ToastContext';
import { campusService } from '@/services/campusService';
import {
  credentialService,
  type CertificateCategory,
  type DigitalIdentityItem,
} from '@/services/credentialService';
import { extractApiErrorMessage } from '@/utils/validation';

const CATEGORIES: Array<{ value: CertificateCategory; label: string }> = [
  { value: 'bonafide', label: 'Bonafide' },
  { value: 'participation', label: 'Participation' },
  { value: 'achievement', label: 'Achievement' },
  { value: 'course_completion', label: 'Course Completion' },
  { value: 'internship', label: 'Internship' },
  { value: 'custom', label: 'Custom' },
];

export function CredentialsPage() {
  const { user } = useAuth();
  const toast = useToast();

  const [tab, setTab] = useState<'id' | 'certificates'>('id');
  const [loading, setLoading] = useState(true);

  // Student Digital ID
  const [myId, setMyId] = useState<DigitalIdentityItem | null>(null);
  const [cardBack, setCardBack] = useState(false);

  // Admin Digital ID
  const [ids, setIds] = useState<DigitalIdentityItem[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [idSearch, setIdSearch] = useState('');
  const [issueStudentId, setIssueStudentId] = useState('');
  const [programme, setProgramme] = useState('B.Tech');

  // Certificates
  const [requests, setRequests] = useState<any[]>([]);
  const [issuedCerts, setIssuedCerts] = useState<any[]>([]);
  const [reqForm, setReqForm] = useState({
    category: 'bonafide' as CertificateCategory,
    title: '',
    purpose: '',
    achievementDetails: '',
  });
  const [recStudentId, setRecStudentId] = useState('');

  const loadAll = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      if (user.role === 'student') {
        const [idRes, reqRes, issRes] = await Promise.all([
          credentialService.getMyDigitalId(),
          credentialService.listCertificateRequests({ limit: 25 }),
          credentialService.listIssuedCertificates(),
        ]);
        setMyId(idRes);
        setRequests(reqRes.data || []);
        setIssuedCerts(issRes.data || []);
      } else if (user.role === 'faculty') {
        const [stuRes, reqRes] = await Promise.all([
          campusService.listStudents({ limit: 100 }),
          credentialService.listCertificateRequests({ limit: 25 }),
        ]);
        setStudents(stuRes.data || []);
        setRequests(reqRes.data || []);
        if (!recStudentId && stuRes.data?.length) setRecStudentId(stuRes.data[0].user._id);
      } else {
        const [idRes, stuRes, reqRes, issRes] = await Promise.all([
          credentialService.listDigitalIds({ search: idSearch || undefined, limit: 25 }),
          campusService.listStudents({ limit: 100 }),
          credentialService.listCertificateRequests({ limit: 30 }),
          credentialService.listIssuedCertificates(),
        ]);
        setIds(idRes.data || []);
        setStudents(stuRes.data || []);
        setRequests(reqRes.data || []);
        setIssuedCerts(issRes.data || []);
        if (!issueStudentId && stuRes.data?.length) setIssueStudentId(stuRes.data[0].user._id);
      }
    } catch (err) {
      toast.error('Failed to load credentials', extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [user, idSearch, issueStudentId, recStudentId, toast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const originUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const handleIssueId = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueStudentId) return;
    try {
      await credentialService.issueDigitalId({ student: issueStudentId, programme });
      toast.success('Digital Student ID issued');
      loadAll();
    } catch (err) {
      toast.error('Issue failed', extractApiErrorMessage(err));
    }
  };

  const handleReissueId = async (id: string) => {
    try {
      await credentialService.reissueDigitalId(id);
      toast.success('Digital ID reissued');
      loadAll();
    } catch (err) {
      toast.error('Reissue failed', extractApiErrorMessage(err));
    }
  };

  const handleRevokeId = async (id: string) => {
    const reason = window.prompt('Enter revocation reason (min 3 chars):');
    if (!reason || reason.trim().length < 3) return;
    try {
      await credentialService.revokeDigitalId(id, reason.trim());
      toast.info('Digital ID revoked');
      loadAll();
    } catch (err) {
      toast.error('Revoke failed', extractApiErrorMessage(err));
    }
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (user?.role === 'faculty') {
        await credentialService.recommendCertificate({
          student: recStudentId,
          ...reqForm,
          achievementDetails: reqForm.achievementDetails || reqForm.purpose,
        });
        toast.success('Recommendation submitted for admin approval');
      } else {
        await credentialService.submitCertificateRequest(reqForm);
        toast.success('Certificate request submitted');
      }
      setReqForm({ category: 'bonafide', title: '', purpose: '', achievementDetails: '' });
      loadAll();
    } catch (err) {
      toast.error('Submission failed', extractApiErrorMessage(err));
    }
  };

  const handleReview = async (id: string, status: 'approved' | 'rejected') => {
    let rejectionReason: string | undefined;
    if (status === 'rejected') {
      const r = window.prompt('Enter rejection reason:');
      if (!r || r.trim().length < 3) return;
      rejectionReason = r.trim();
    }
    try {
      await credentialService.reviewCertificateRequest(id, { status, rejectionReason });
      toast.success(`Request ${status}`);
      loadAll();
    } catch (err) {
      toast.error('Review failed', extractApiErrorMessage(err));
    }
  };

  const handleIssueCert = async (requestId: string) => {
    try {
      await credentialService.issueCertificate(requestId);
      toast.success('Certificate issued');
      loadAll();
    } catch (err) {
      toast.error('Issuance failed', extractApiErrorMessage(err));
    }
  };

  const handleRevokeCert = async (certId: string) => {
    const reason = window.prompt('Enter certificate revocation reason:');
    if (!reason || reason.trim().length < 3) return;
    try {
      await credentialService.revokeIssuedCertificate(certId, reason.trim());
      toast.info('Certificate revoked');
      loadAll();
    } catch (err) {
      toast.error('Revoke failed', extractApiErrorMessage(err));
    }
  };

  return (
    <AppShell
      title="Digital ID & Certificates"
      subtitle="Official digital student identity cards, certificate workflows & QR verification"
    >
      <div className="mb-5 flex flex-wrap gap-2">
        {user?.role !== 'faculty' && (
          <button
            type="button"
            onClick={() => setTab('id')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              tab === 'id'
                ? 'border border-cyan-400/50 bg-cyan-400/15 text-cyan-200'
                : 'border border-slate-800 bg-navy-950/60 text-slate-400 hover:text-white'
            }`}
          >
            <BadgeCheck className="h-4 w-4" />
            {user?.role === 'admin' ? 'Digital ID Management' : 'My Digital ID'}
          </button>
        )}
        <button
          type="button"
          onClick={() => setTab('certificates')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            tab === 'certificates' || user?.role === 'faculty'
              ? 'border border-cyan-400/50 bg-cyan-400/15 text-cyan-200'
              : 'border border-slate-800 bg-navy-950/60 text-slate-400 hover:text-white'
          }`}
        >
          <Award className="h-4 w-4" />
          {user?.role === 'faculty' ? 'Recommend Certificates' : 'Certificates'}
        </button>
      </div>

      {loading ? (
        <div className="glass-panel rounded-2xl p-8 text-center font-mono text-xs text-cyan-300">
          Loading credentials...
        </div>
      ) : user?.role === 'student' && tab === 'id' ? (
        <div className="grid gap-6 lg:grid-cols-2">
          {!myId ? (
            <div className="glass-panel rounded-2xl p-8 text-center text-xs text-slate-300 lg:col-span-2">
              Your official Digital Student ID has not been issued yet. Contact your campus
              administrator.
            </div>
          ) : (
            <>
              {/* Student ID Card */}
              <div className="rounded-3xl border border-cyan-400/45 bg-[#060d20] p-6 shadow-2xl print:border-slate-400">
                <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
                  <div>
                    <p className="font-display text-xs font-bold uppercase tracking-wider text-cyan-300">
                      {myId.snapshot.institutionName}
                    </p>
                    <p className="font-mono text-[10px] text-slate-400">
                      DIGITAL STUDENT IDENTITY • v{myId.version}
                    </p>
                  </div>
                  <span
                    className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                      myId.status === 'active'
                        ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                        : 'border-rose-400/40 bg-rose-500/15 text-rose-300'
                    }`}
                  >
                    {myId.status}
                  </span>
                </div>

                {!cardBack ? (
                  <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-3.5">
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-cyan-400/40 bg-cyan-400/15 font-display text-2xl font-bold text-cyan-200">
                        {myId.snapshot.studentName.charAt(0).toUpperCase()}
                      </div>
                      <div className="space-y-1 text-xs">
                        <p className="font-display text-base font-bold text-white">
                          {myId.snapshot.studentName}
                        </p>
                        <p className="font-mono text-cyan-300">{myId.snapshot.registrationNo}</p>
                        <p className="text-slate-300">
                          {myId.snapshot.departmentName} ({myId.snapshot.departmentCode})
                        </p>
                        <p className="text-slate-400">
                          {myId.snapshot.programme} • Sem {myId.snapshot.semester} (Sec{' '}
                          {myId.snapshot.section})
                        </p>
                        <p className="font-mono text-[11px] text-slate-400">
                          Card: {myId.cardNumber}
                        </p>
                      </div>
                    </div>

                    <div className="w-fit rounded-xl bg-white p-2">
                      <QRCodeSVG
                        value={`${originUrl}/verify/student-id/${myId.verificationId}`}
                        size={108}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 space-y-2 rounded-2xl border border-slate-800 bg-[#091128] p-4 text-xs text-slate-300">
                    <p>
                      <span className="text-slate-400">Academic Year:</span>{' '}
                      {myId.snapshot.academicYear}
                    </p>
                    <p>
                      <span className="text-slate-400">Issued On:</span>{' '}
                      {new Date(myId.issuedAt).toLocaleDateString()}
                    </p>
                    <p>
                      <span className="text-slate-400">Expires On:</span>{' '}
                      {new Date(myId.expiresAt).toLocaleDateString()}
                    </p>
                    <p className="font-mono text-[11px] text-cyan-300">
                      Verification ID: {myId.verificationId}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Scan the QR code to verify current live status.
                    </p>
                  </div>
                )}

                <div className="mt-5 flex flex-wrap gap-2 print:hidden">
                  <button
                    type="button"
                    onClick={() => setCardBack((b) => !b)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-navy-950/70 px-3 py-2 text-xs text-slate-200 hover:border-cyan-400/50"
                  >
                    <FlipHorizontal className="h-3.5 w-3.5" />
                    {cardBack ? 'Front View' : 'Back View'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      credentialService.downloadDigitalIdPdf(myId._id, `${myId.cardNumber}.pdf`)
                    }
                    className="btn-cyber-primary px-3.5 py-2 text-xs"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 px-3 py-2 text-xs text-slate-200"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Print
                  </button>
                  <Link
                    to={`/verify/student-id/${myId.verificationId}`}
                    className="inline-flex items-center gap-1 rounded-xl border border-cyan-400/35 px-3 py-2 text-xs text-cyan-300"
                  >
                    Verify Page <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            </>
          )}
        </div>
      ) : user?.role === 'admin' && tab === 'id' ? (
        <div className="space-y-6">
          <form
            onSubmit={handleIssueId}
            className="glass-panel grid gap-3 rounded-2xl p-5 sm:grid-cols-3"
          >
            <select
              required
              value={issueStudentId}
              onChange={(e) => setIssueStudentId(e.target.value)}
              className="cyber-input py-2 text-xs"
            >
              <option value="">Select Student</option>
              {students.map((s) => (
                <option key={s._id} value={s.user._id}>
                  {s.rollNumber} — {s.user.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={programme}
              onChange={(e) => setProgramme(e.target.value)}
              placeholder="Programme (e.g. B.Tech)"
              className="cyber-input py-2 text-xs"
            />
            <button type="submit" className="btn-cyber-primary py-2 text-xs">
              <Plus className="h-4 w-4" />
              Issue Digital ID
            </button>
          </form>

          <div className="glass-panel rounded-2xl p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-sm font-bold text-white">Issued Digital IDs</h2>
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="search"
                  placeholder="Search card or student..."
                  value={idSearch}
                  onChange={(e) => setIdSearch(e.target.value)}
                  className="cyber-input py-2 pl-8 text-xs"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 pr-3">Card No</th>
                    <th className="py-2 pr-3">Student</th>
                    <th className="py-2 pr-3">Dept / Sem</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {ids.map((item) => (
                    <tr key={item._id}>
                      <td className="py-2.5 pr-3 font-mono text-cyan-300">
                        {item.cardNumber} (v{item.version})
                      </td>
                      <td className="py-2.5 pr-3 text-white">{item.snapshot.studentName}</td>
                      <td className="py-2.5 pr-3 text-slate-300">
                        {item.snapshot.departmentCode} • Sem {item.snapshot.semester}
                      </td>
                      <td className="py-2.5 pr-3 font-mono uppercase">{item.status}</td>
                      <td className="flex flex-wrap gap-1.5 py-2.5">
                        <button
                          type="button"
                          onClick={() => handleReissueId(item._id)}
                          className="inline-flex items-center gap-1 rounded border border-cyan-400/40 px-2 py-1 text-[11px] text-cyan-200"
                        >
                          <RefreshCw className="h-3 w-3" /> Reissue
                        </button>
                        {item.status !== 'revoked' && (
                          <button
                            type="button"
                            onClick={() => handleRevokeId(item._id)}
                            className="inline-flex items-center gap-1 rounded border border-rose-400/40 px-2 py-1 text-[11px] text-rose-300"
                          >
                            <ShieldOff className="h-3 w-3" /> Revoke
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* Certificates Tab (Student / Faculty / Admin) */
        <div className="space-y-6">
          {(user?.role === 'student' || user?.role === 'faculty') && (
            <form onSubmit={handleSubmitRequest} className="glass-panel space-y-3 rounded-2xl p-5">
              <h2 className="font-display text-sm font-bold text-white">
                {user.role === 'faculty'
                  ? 'Recommend Student Certificate'
                  : 'Request Official Certificate'}
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {user.role === 'faculty' && (
                  <select
                    required
                    value={recStudentId}
                    onChange={(e) => setRecStudentId(e.target.value)}
                    className="cyber-input py-2 text-xs"
                  >
                    {students.map((s) => (
                      <option key={s._id} value={s.user._id}>
                        {s.rollNumber} — {s.user.name}
                      </option>
                    ))}
                  </select>
                )}
                <select
                  value={reqForm.category}
                  onChange={(e) =>
                    setReqForm((f) => ({ ...f, category: e.target.value as CertificateCategory }))
                  }
                  className="cyber-input py-2 text-xs"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <input
                  required
                  type="text"
                  placeholder="Certificate Title"
                  value={reqForm.title}
                  onChange={(e) => setReqForm((f) => ({ ...f, title: e.target.value }))}
                  className="cyber-input py-2 text-xs"
                />
              </div>
              <input
                required
                type="text"
                placeholder="Purpose / Reason"
                value={reqForm.purpose}
                onChange={(e) => setReqForm((f) => ({ ...f, purpose: e.target.value }))}
                className="cyber-input py-2 text-xs"
              />
              <button type="submit" className="btn-cyber-primary px-4 py-2 text-xs">
                <Plus className="h-4 w-4" />
                {user.role === 'faculty' ? 'Submit Recommendation' : 'Submit Request'}
              </button>
            </form>
          )}

          {/* Requests Table */}
          <div className="glass-panel rounded-2xl p-5">
            <h3 className="mb-3 font-display text-sm font-bold text-white">
              Certificate Requests & Recommendations
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 pr-3">Title</th>
                    <th className="py-2 pr-3">Student</th>
                    <th className="py-2 pr-3">Category</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {requests.map((r) => (
                    <tr key={r._id}>
                      <td className="py-2.5 pr-3 font-semibold text-white">{r.title}</td>
                      <td className="py-2.5 pr-3 text-slate-300">{r.student?.name}</td>
                      <td className="py-2.5 pr-3 uppercase font-mono text-[10px]">
                        {r.category}
                      </td>
                      <td className="py-2.5 pr-3 uppercase font-mono text-[10px] text-cyan-300">
                        {r.status}
                      </td>
                      <td className="flex flex-wrap gap-1.5 py-2.5">
                        {user?.role === 'student' && r.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() =>
                              credentialService.cancelCertificateRequest(r._id).then(loadAll)
                            }
                            className="rounded border border-rose-400/40 px-2 py-1 text-[11px] text-rose-300"
                          >
                            Cancel
                          </button>
                        )}
                        {user?.role === 'admin' &&
                          ['pending', 'under_review'].includes(r.status) && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleReview(r._id, 'approved')}
                                className="rounded border border-emerald-400/40 px-2 py-1 text-[11px] text-emerald-300"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => handleReview(r._id, 'rejected')}
                                className="rounded border border-rose-400/40 px-2 py-1 text-[11px] text-rose-300"
                              >
                                Reject
                              </button>
                            </>
                          )}
                        {user?.role === 'admin' && r.status === 'approved' && (
                          <button
                            type="button"
                            onClick={() => handleIssueCert(r._id)}
                            className="rounded border border-cyan-400/50 bg-cyan-400/15 px-2 py-1 text-[11px] text-cyan-200"
                          >
                            Issue Certificate
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Issued Certificates */}
          {user?.role !== 'faculty' && (
            <div className="glass-panel rounded-2xl p-5">
              <h3 className="mb-3 font-display text-sm font-bold text-white">Issued Certificates</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {issuedCerts.map((c) => (
                  <div
                    key={c._id}
                    className="rounded-xl border border-slate-800 bg-[#091128] p-4 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-display font-bold text-white">{c.snapshot.title}</p>
                        <p className="font-mono text-[11px] text-cyan-300">
                          {c.certificateNumber}
                        </p>
                      </div>
                      <span className="font-mono text-[10px] uppercase text-emerald-300">
                        {c.status}
                      </span>
                    </div>
                    <p className="mt-1.5 text-slate-300">{c.snapshot.recipientName}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          credentialService.downloadCertificatePdf(
                            c._id,
                            `${c.certificateNumber}.pdf`
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-2.5 py-1 text-[11px] text-cyan-200"
                      >
                        <Download className="h-3 w-3" /> PDF
                      </button>
                      <Link
                        to={`/verify/certificate/${c.verificationId}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] text-slate-300"
                      >
                        Verify <ExternalLink className="h-3 w-3" />
                      </Link>
                      {user?.role === 'admin' && c.status === 'valid' && (
                        <button
                          type="button"
                          onClick={() => handleRevokeCert(c._id)}
                          className="rounded-lg border border-rose-400/40 px-2.5 py-1 text-[11px] text-rose-300"
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}
