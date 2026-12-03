import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock, Plus, Check, RotateCcw, Pencil, Trash2, X, AlertCircle } from 'lucide-react';
import { scheduleService } from '../services/scheduleService';
import { businessService } from '../services/businessService';
import { contentService } from '../services/contentService';

const stamp = (date) => new Date(date).toLocaleString();
const initialForm = { businessId: '', contentId: '', platform: '', scheduledAt: '', publishMode: 'manual_approval' };

export const SchedulePage = () => {
  const [businesses, setBusinesses] = useState([]);
  const [contents, setContents] = useState([]);
  const [posts, setPosts] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const [b, c, s] = await Promise.all([businessService.getAll(), contentService.getHistory({ limit: 100 }), scheduleService.list(filter ? { status: filter } : {})]);
      setBusinesses(b.data || []); setContents(c.data || []); setPosts(s.data || []);
    } catch (error) { setNotice(error.message || 'Unable to load scheduler data'); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [filter]);

  const selectedBusiness = businesses.find((b) => (b._id || b.id) === form.businessId);
  const pages = selectedBusiness?.socialMediaPages?.filter((p) => p.connected) || [];
  const options = useMemo(() => contents.filter((c) => c.businessId?._id === form.businessId || c.businessId?.id === form.businessId || c.businessId === form.businessId), [contents, form.businessId]);
  const updateForm = (field, value) => setForm((prev) => ({ ...prev, [field]: value }));

  const submit = async (event) => {
    event.preventDefault(); setBusy(true); setNotice('');
    try {
      const payload = { ...form, scheduledAt: new Date(form.scheduledAt).toISOString() };
      if (editing) await scheduleService.update(editing, { scheduledAt: payload.scheduledAt, publishMode: payload.publishMode });
      else await scheduleService.create(payload);
      setShowForm(false); setEditing(null); setForm(initialForm); setNotice(editing ? 'Schedule updated.' : 'Post scheduled.'); await load();
    } catch (error) { setNotice(error.message || 'Unable to save schedule'); }
    finally { setBusy(false); }
  };
  const run = async (action, id, success) => { setBusy(true); setNotice(''); try { await action(id); setNotice(success); await load(); } catch (error) { setNotice(error.message || 'Action failed'); } finally { setBusy(false); } };
  const openEdit = (post) => { setEditing(post._id); setForm({ ...initialForm, scheduledAt: new Date(post.scheduledAt).toISOString().slice(0, 16), publishMode: post.publishMode }); setShowForm(true); };
  const badge = (value) => <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700">{value?.replaceAll('_', ' ')}</span>;

  return <div className="space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-2xl font-bold text-slate-900">Post Scheduler</h1><p className="mt-1 text-sm text-slate-500">Plan posts, review approvals, and track publishing attempts.</p></div><button onClick={() => { setEditing(null); setForm(initialForm); setShowForm(true); }} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"><Plus size={16}/> Schedule New Post</button></header>
    {notice && <div className="flex items-start gap-2 rounded-xl border border-indigo-100 bg-indigo-50 p-3 text-sm text-indigo-800"><AlertCircle size={17} className="mt-0.5 shrink-0"/>{notice}</div>}
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="mb-4 flex items-center justify-between"><div className="flex items-center gap-2 font-bold text-slate-800"><CalendarClock size={18} className="text-indigo-600"/> Scheduled posts</div><select value={filter} onChange={(e) => setFilter(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs"><option value="">All statuses</option><option value="scheduled">Scheduled</option><option value="published">Published</option><option value="failed">Failed</option></select></div>
      {loading ? <div className="p-10 text-center text-sm text-slate-400">Loading schedules…</div> : posts.length === 0 ? <div className="p-10 text-center text-sm text-slate-500">No posts scheduled yet.</div> : <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead><tr className="border-b text-[11px] uppercase tracking-wide text-slate-400"><th className="p-3">Post preview</th><th className="p-3">Platform</th><th className="p-3">Mode</th><th className="p-3">Scheduled for</th><th className="p-3">Status / retries</th><th className="p-3">Actions</th></tr></thead><tbody className="divide-y divide-slate-100">{posts.map((post) => { const content = post.contentId && typeof post.contentId === 'object' ? post.contentId : contents.find((c) => (c._id || c.id) === post.contentId); const id = post._id || post.id; return <tr key={id} className="align-top"><td className="max-w-xs p-3"><p className="line-clamp-2 text-xs leading-relaxed text-slate-700">{content?.generatedCaption || 'Content unavailable'}</p>{post.lastError && <details className="mt-2 text-xs text-red-700"><summary className="cursor-pointer font-semibold">Latest error</summary><p className="mt-1">{post.lastError}</p>{post.errorLog?.map((entry, i) => <p key={i} className="mt-1 text-red-600">Attempt {entry.attempt} · {entry.message} · {stamp(entry.timestamp)}</p>)}</details>}</td><td className="p-3">{badge(post.platform)}</td><td className="p-3">{badge(post.publishMode)}</td><td className="whitespace-nowrap p-3 text-xs text-slate-600">{stamp(post.scheduledAt)}</td><td className="p-3"><div className="space-y-1">{badge(post.status)}<div className="text-[11px] text-slate-500">{post.approvalStatus?.replaceAll('_', ' ')} · {post.retryCount || 0}/{post.maxRetries || 3}</div></div></td><td className="p-3"><div className="flex flex-wrap gap-1.5">{post.approvalStatus === 'pending_approval' && <button disabled={busy} title="Approve" onClick={() => run(scheduleService.approve, id, 'Post approved.')} className="rounded-lg border border-emerald-200 p-2 text-emerald-700 hover:bg-emerald-50"><Check size={15}/></button>}{post.status === 'failed' && <button disabled={busy} title="Retry now" onClick={() => run(scheduleService.retry, id, 'Retry queued.')} className="rounded-lg border border-amber-200 p-2 text-amber-700 hover:bg-amber-50"><RotateCcw size={15}/></button>}{['scheduled','failed'].includes(post.status) && <button disabled={busy} title="Reschedule" onClick={() => openEdit(post)} className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"><Pencil size={15}/></button>}{['scheduled','failed'].includes(post.status) && <button disabled={busy} title="Cancel / delete" onClick={() => run(scheduleService.remove, id, 'Schedule deleted.')} className="rounded-lg border border-red-200 p-2 text-red-600 hover:bg-red-50"><Trash2 size={15}/></button>}</div></td></tr>; })}</tbody></table></div>}
    </section>
    {showForm && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) setShowForm(false); }}><form onSubmit={submit} className="w-full max-w-xl space-y-4 rounded-2xl bg-white p-6 shadow-2xl"><div className="flex items-center justify-between"><h2 className="text-lg font-bold text-slate-900">{editing ? 'Reschedule Post' : 'Schedule New Post'}</h2><button type="button" onClick={() => setShowForm(false)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"><X size={18}/></button></div>
      <label className="block text-xs font-semibold text-slate-600">Business<select required disabled={!!editing} value={form.businessId} onChange={(e) => { updateForm('businessId', e.target.value); updateForm('contentId', ''); updateForm('platform', ''); }} className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-sm"><option value="">Choose business</option>{businesses.map((b) => <option key={b._id || b.id} value={b._id || b.id}>{b.businessName}</option>)}</select></label>
      {!editing && <><label className="block text-xs font-semibold text-slate-600">Connected social page<select required value={form.platform} onChange={(e) => { updateForm('platform', e.target.value); updateForm('contentId', ''); }} className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-sm"><option value="">Choose platform</option>{pages.map((p) => <option key={p._id || p.pageName} value={p.platform}>{p.platform} · {p.pageName}</option>)}</select></label><label className="block text-xs font-semibold text-slate-600">Generated content<select required value={form.contentId} onChange={(e) => updateForm('contentId', e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-sm"><option value="">Choose post content</option>{options.filter((c) => c.platform === form.platform).map((c) => <option key={c._id || c.id} value={c._id || c.id}>{c.generatedCaption?.slice(0, 90)}</option>)}</select></label></>}
      <label className="block text-xs font-semibold text-slate-600">Date &amp; time<input required type="datetime-local" value={form.scheduledAt} onChange={(e) => updateForm('scheduledAt', e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-sm"/></label>
      <fieldset><legend className="mb-2 text-xs font-semibold text-slate-600">Publishing mode</legend><div className="grid grid-cols-2 gap-3">{[['manual_approval','Manual approval'],['auto_publish','Auto-publish']].map(([value,label]) => <label key={value} className={`cursor-pointer rounded-xl border p-3 text-sm ${form.publishMode===value?'border-indigo-500 bg-indigo-50 text-indigo-800':'border-slate-200 text-slate-600'}`}><input type="radio" name="publishMode" value={value} checked={form.publishMode===value} onChange={(e) => updateForm('publishMode', e.target.value)} className="mr-2"/>{label}</label>)}</div></fieldset>
      <div className="flex justify-end gap-2 pt-2"><button type="button" onClick={() => setShowForm(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600">Cancel</button><button disabled={busy} className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy?'Saving…':editing?'Save schedule':'Schedule post'}</button></div>
    </form></div>}
  </div>;
};
