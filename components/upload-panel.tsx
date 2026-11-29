"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ExternalLink, FolderOpen, Plus, RefreshCcw, Search, Unplug, Upload } from "lucide-react";
import CreatorPageHeader from "@/components/creator-page-header";
import ContentDialog from "@/components/content-dialog";
import PlatformIcon from "@/components/platform-icon";
import { contentCreatorQueue } from "@/lib/content-origin";
import { supportsUpload } from "@/lib/upload-policy";
import type { UploadAccount } from "@/lib/upload-accounts";
import type { Asset, PublishItem } from "@/lib/types";

type AccountState = { profile: string; profileExists: boolean; accounts: UploadAccount[]; checkedAt: string };
async function request(url: string, method = "GET", body?: object) {
  const response = await fetch(url, { method, cache: "no-store", ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}) });
  const json = await response.json();
  if (!response.ok) throw new Error(json.error || "The request failed. Try again.");
  return json;
}
export default function UploadPanel({ data, refresh, onNavigate }: { data: { assets: Asset[]; publishQueue: PublishItem[] }; refresh: () => Promise<void>; onNavigate: (view: string) => void }) {
  const [state, setState] = useState<AccountState | null>(null), [loading, setLoading] = useState(true), [error, setError] = useState("");
  const [busy, setBusy] = useState(""), [notice, setNotice] = useState(""), [connectUrl, setConnectUrl] = useState("");
  const [selected, setSelected] = useState(""), [accountId, setAccountId] = useState(""), [query, setQuery] = useState("");
  const [review, setReview] = useState<{ contentId: string; accountId: string; revision: number; caption: string; accountName: string; platform: string; retry: boolean; approve: boolean } | null>(null);
  const [remove, setRemove] = useState<UploadAccount | null>(null);
  const lock = useRef(false);
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setState(await request("/api/integrations/upload-post/accounts")); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not load accounts."); setState(null); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const items = useMemo(() => contentCreatorQueue(data.publishQueue, data.assets).slice().reverse(), [data.publishQueue, data.assets]);
  const item = items.find(row => row.id === selected), asset = data.assets.find(row => row.id === item?.assetId);
  const kind = item?.generationType || asset?.type || "text";
  const account = state?.accounts.find(row => row.id === accountId);
  const caption = item ? [item.caption, ...(item.hashtags || [])].filter(Boolean).join("\n\n") : "";
  const ready = (row: PublishItem) => ["draft", "done", "scheduled", "published"].includes(row.status) && data.assets.some(a => a.id === row.assetId && a.status === "ready");
  const previousUploads = (item?.uploads || []).filter(row => row.accountId === accountId);
  const previousUpload = previousUploads[previousUploads.length - 1];
  const needsApproval = item?.approvalStatus === "pending" || item?.approvalStatus === "rejected" || (item?.generationSettings?.approvalMode === "generate-and-wait" && item?.approvalStatus !== "approved");
  const unavailable = !item ? "Choose content from My Contents." : !ready(item) ? "This content is not ready yet." : !caption.trim() ? "Add a caption or hashtag in My Contents first." : !account ? "Choose a destination account." : !account.enabled || account.reauthRequired ? "Enable or reconnect this account first." : !supportsUpload(account.key, kind) ? `${account.platform} does not support this content type here.` : previousUpload && previousUpload.status !== "failed" ? "Already submitted to this account. Check upload history below." : item.publishingStartedAt && !item.uploads?.length ? "An existing publishing request needs review first." : "";
  async function perform(key: string, work: () => Promise<void>) {
    if (lock.current) return; lock.current = true; setBusy(key); setError(""); setNotice("");
    try { await work(); } catch (err) { setError(err instanceof Error ? err.message : "The request failed."); }
    finally { lock.current = false; setBusy(""); }
  }
  function connect() { void perform("connect", async () => {
    const result = await request("/api/integrations/upload-post/connect", "POST");
    const url = new URL(result.access_url);
    if (url.protocol !== "https:" || !(url.hostname === "upload-post.com" || url.hostname.endsWith(".upload-post.com"))) throw new Error("Upload Post returned an invalid connection link.");
    setConnectUrl(url.href); window.open(url.href, "_blank", "noopener,noreferrer");
    setNotice("Finish connecting in Upload Post, then refresh accounts here.");
  }); }
  return <div className="upload-page">
    <CreatorPageHeader title="Uploading" art="operations"><button type="button" onClick={() => onNavigate("publish")}><FolderOpen size={17}/>My Contents</button></CreatorPageHeader>
    <section className="upload-section" aria-labelledby="upload-accounts-title">
      <div className="upload-section-head"><div><h2 id="upload-accounts-title">Connected accounts</h2><p>Choose which Upload Post accounts this website can use.</p></div><div className="upload-actions"><button type="button" disabled={loading || Boolean(busy)} onClick={() => void load()}><RefreshCcw size={16}/>{loading ? "Checking…" : "Refresh accounts"}</button><button type="button" className="primary" disabled={Boolean(busy)} onClick={connect}><Plus size={17}/>{busy === "connect" ? "Opening…" : "Add account"}</button></div></div>
      {state && <p className="upload-account-summary">{state.accounts.length} connected · {state.accounts.filter(a => a.enabled && a.supported && !a.reauthRequired).length} enabled and ready · Checked {new Date(state.checkedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</p>}
      {loading && <p role="status">Checking your Upload Post connections…</p>}
      {state && !state.accounts.length && <div className="upload-empty"><Unplug size={28}/><h3>No accounts connected yet</h3><p>Add an account to start uploading your saved content.</p></div>}
      <div className="upload-accounts">{state?.accounts.map(a => <article className="upload-account" key={a.id}>
        <div className="upload-account-identity"><PlatformIcon platform={a.platform}/><div><h3>{a.displayName}</h3><p>{a.platform}{a.handle ? ` · @${a.handle.replace(/^@/, "")}` : ""}</p></div></div>
        <span className={`upload-state ${a.reauthRequired ? "warning" : ""}`}>{a.reauthRequired ? "Reconnect required" : !a.supported ? "Not supported here" : a.enabled ? "Connected · Enabled" : "Connected · Disabled"}</span>
        <div className="upload-account-actions"><button type="button" role="switch" aria-checked={a.enabled} aria-label={`Use ${a.displayName} on this website`} disabled={Boolean(busy) || !a.supported} onClick={() => void perform(a.id, async () => { await request("/api/integrations/upload-post/accounts", "PATCH", { accountId: a.id, enabled: !a.enabled }); await load(); })}><span className="upload-toggle" aria-hidden="true">{a.enabled && <Check size={14}/>}</span>{a.enabled ? "Enabled" : "Disabled"}</button>
        {a.reauthRequired && <button type="button" disabled={Boolean(busy)} onClick={connect}>Reconnect</button>}
        <button type="button" disabled={Boolean(busy)} aria-label={`Remove ${a.displayName}`} onClick={() => setRemove(a)}><Unplug size={15}/>Remove</button></div>
      </article>)}</div>
      <p className="upload-helper">Disable keeps the account connected to Upload Post. Remove disconnects it from Upload Post. Platform limits and media requirements still apply.</p>
      {connectUrl && <a href={connectUrl} target="_blank" rel="noreferrer">Open account connection page <ExternalLink size={14}/></a>}
    </section>
    {error && <div className="upload-alert" role="alert">{error}</div>}{notice && <div className="upload-notice" role="status">{notice}</div>}
    <div className="upload-compose">
      <section className="upload-section" aria-labelledby="upload-content-title"><div className="upload-section-head"><div><h2 id="upload-content-title">1. Choose your content</h2><p>Use the saved media, caption and hashtags from My Contents.</p></div></div>
        <label className="upload-search"><Search size={17}/><span className="sr-only">Search saved content</span><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search saved content"/></label>
        <div className="upload-content-list">{items.filter(row => `${row.caption || ""} ${row.title}`.toLowerCase().includes(query.toLowerCase())).map(row => <button type="button" className={`upload-content-choice ${selected === row.id ? "selected" : ""}`} key={row.id} aria-pressed={selected === row.id} onClick={() => setSelected(row.id)}><span><strong>{row.caption || `Untitled ${row.generationType || "content"}`}</strong><small>{row.generationType || "content"} · {ready(row) ? "Ready" : row.status}</small></span><span className="upload-choice-mark" aria-hidden="true">{selected === row.id && <Check size={17}/>}</span></button>)}</div>
        {!items.length && <div className="upload-empty"><FolderOpen size={28}/><h3>Your content will appear here</h3><button type="button" onClick={() => onNavigate("publish")}>Go to My Contents</button></div>}
        {!!items.length && !items.some(row => `${row.caption || ""} ${row.title}`.toLowerCase().includes(query.toLowerCase())) && <p>No content matches your search.</p>}
      </section>
      <section className="upload-section upload-review" aria-labelledby="upload-destination-title"><h2 id="upload-destination-title">2. Review & upload</h2>
        <label htmlFor="upload-destination">Destination account</label><select id="upload-destination" value={accountId} onChange={event => setAccountId(event.target.value)} disabled={!state || Boolean(busy)}><option value="">Choose an account</option>{state?.accounts.map(a => <option key={a.id} value={a.id} disabled={!a.enabled || a.reauthRequired || !a.supported || !supportsUpload(a.key, kind)}>{a.platform} · {a.displayName}{!a.enabled ? " (disabled)" : a.reauthRequired ? " (reconnect)" : !supportsUpload(a.key, kind) ? " (incompatible)" : ""}</option>)}</select>
        {item ? <><div className="upload-preview">{kind === "image" && asset?.assetUrl ? <img src={asset.assetUrl} alt="Selected content preview"/> : kind === "video" && asset?.assetUrl ? <video src={asset.assetUrl} controls preload="metadata"/> : <Upload size={32}/>}</div><h3>Caption & hashtags</h3><p className="upload-copy">{caption || "No publishing copy saved."}</p><button type="button" onClick={() => onNavigate("publish")}>Edit in My Contents</button></> : <div className="upload-empty"><Upload size={32}/><p>Select content to preview it here.</p></div>}
        <p className="upload-helper" id="upload-readiness">{unavailable || (previousUpload?.status === "failed" ? "The previous attempt failed. Check the account for an existing post before reviewing a retry." : needsApproval ? "This content needs approval. Review the saved copy and explicitly approve it in the next step." : "Ready for review. The next step confirms this account and publishes immediately.")}</p>
        <button type="button" className="primary upload-submit" disabled={Boolean(unavailable) || Boolean(busy) || loading} aria-describedby="upload-readiness" onClick={() => item && account && setReview({ contentId: item.id, accountId: account.id, revision: item.copyRevision || 0, caption, accountName: account.displayName, platform: account.platform, retry: previousUpload?.status === "failed", approve: needsApproval })}><Upload size={17}/>Review upload</button>
      </section>
    </div>
    <section className="upload-section" aria-labelledby="upload-history-title"><h2 id="upload-history-title">Upload history</h2><div className="upload-history">{items.flatMap(row => (row.uploads || []).map(upload => <article key={upload.id}><div><strong>{upload.platform} · {upload.accountName}</strong><p>{upload.caption || row.caption || "Saved content"}</p><small>{new Date(upload.createdAt).toLocaleString()} · {upload.status === "published" ? "Published" : upload.status === "processing" ? "Processing" : upload.status === "draft" ? "Sent to drafts" : upload.status === "failed" ? "Failed" : "Awaiting confirmation"}</small><p>{upload.message}</p></div>{["submitting", "processing", "unknown"].includes(upload.status) && <button type="button" disabled={Boolean(busy)} onClick={() => void perform(upload.id, async () => { await request("/api/content-uploads", "PATCH", { contentId: row.id, uploadId: upload.id }); await refresh(); })}><RefreshCcw size={16}/>Refresh status</button>}{upload.postUrl && <a href={upload.postUrl} target="_blank" rel="noreferrer">View post <ExternalLink size={14}/></a>}</article>))}</div>{!items.some(row => row.uploads?.length) && <p className="upload-helper">Uploads submitted from this page will appear here.</p>}</section>
    {review && <ContentDialog compact title="Confirm upload" busy={Boolean(busy)} onClose={() => setReview(null)} description={`${review.retry && review.approve ? "Approve and retry publishing" : review.retry ? "Retry publishing" : review.approve ? "Approve and publish" : "Publish now"} to ${review.accountName} on ${review.platform}.`}><p className="upload-copy">{review.caption}</p><p>{review.retry && review.approve ? "Confirm your approval of the displayed content and that you checked this account: the previous post did not appear. Retrying sends a new publishing request." : review.retry ? "Confirm you checked this account and the previous post did not appear. Retrying sends a new publishing request." : review.approve ? "This confirms your approval of the displayed content and sends it to this account immediately." : "The content will be sent to this account immediately."}</p>{error && <p role="alert">{error}</p>}<div className="dialog-actions"><button type="button" disabled={Boolean(busy)} onClick={() => setReview(null)}>Cancel</button><button type="button" className="primary" disabled={Boolean(busy)} onClick={() => void perform("upload", async () => { const result = await request("/api/content-uploads", "POST", { contentId: review.contentId, accountId: review.accountId, copyRevision: review.revision, retry: review.retry, approve: review.approve, confirm: true }); setReview(null); setNotice(result.upload.message); await refresh(); })}>{busy === "upload" ? "Submitting…" : review.retry && review.approve ? "Approve & retry" : review.retry ? "Confirm retry" : review.approve ? "Approve & upload now" : "Upload now"}</button></div></ContentDialog>}
    {remove && <ContentDialog compact title="Remove connected account?" busy={Boolean(busy)} onClose={() => setRemove(null)} description={`Disconnect ${remove.displayName} from Upload Post. Existing posts remain. Reconnect before uploading again.`}>{error && <p role="alert">{error}</p>}<div className="dialog-actions"><button type="button" disabled={Boolean(busy)} onClick={() => setRemove(null)}>Cancel</button><button type="button" className="primary" disabled={Boolean(busy)} onClick={() => void perform("remove", async () => { await request("/api/integrations/upload-post/accounts", "DELETE", { accountId: remove.id, confirm: true }); setRemove(null); await load(); setNotice("Account disconnected from Upload Post."); })}>Disconnect account</button></div></ContentDialog>}
  </div>;
}
