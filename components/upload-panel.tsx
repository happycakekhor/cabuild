"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, CircleCheck, Clock3, ExternalLink, FileText, FolderOpen, Image as ImageIcon, Plus, RefreshCcw, Search, Settings2, Unplug, Upload, Video } from "lucide-react";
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
  const [view, setView] = useState<"compose" | "history">("compose");
  const [manage, setManage] = useState(false), [pickContent, setPickContent] = useState(false);
  const [contentType, setContentType] = useState("all"), [accountQuery, setAccountQuery] = useState("");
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
  const unavailable = !item ? "Choose content from My Contents." : !ready(item) ? "This content is not ready yet." : !caption.trim() ? "Add a caption or hashtag in My Contents first." : !account ? "Choose a destination account." : !account.enabled || account.reauthRequired ? "Enable or reconnect this account first." : !supportsUpload(account.key, kind) ? `${account.platform} does not support this content type here.` : previousUpload && previousUpload.status !== "failed" ? "Already submitted to this account. Check Upload history." : item.publishingStartedAt && !item.uploads?.length ? "An existing publishing request needs review first." : "";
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
  const history = items.flatMap(row => (row.uploads || []).map(upload => ({ row, upload })));
  const filteredItems = items.filter(row => (contentType === "all" || (row.generationType || data.assets.find(a => a.id === row.assetId)?.type) === contentType) && `${row.caption || ""} ${row.title}`.toLowerCase().includes(query.toLowerCase()));
  const filteredAccounts = state?.accounts.filter(a => `${a.displayName} ${a.platform} ${a.handle}`.toLowerCase().includes(accountQuery.toLowerCase())) || [];
  const accountStatus = (a: UploadAccount) => a.reauthRequired ? "Reconnect required" : !a.supported ? "Not supported here" : !a.enabled ? "Disabled on website" : item && !supportsUpload(a.key, kind) ? `Needs ${a.key === "youtube" ? "video" : "image or video"}` : "Ready to use";
  const media = (preview = false) => kind === "image" && asset?.assetUrl ? <img src={asset.assetUrl} alt="Selected content preview"/> : kind === "video" && asset?.assetUrl ? <video src={asset.assetUrl} controls={!preview} preload="metadata" aria-label="Selected video preview"/> : <div className="upload-text-art">{kind === "video" ? <Video size={28}/> : kind === "image" ? <ImageIcon size={28}/> : <FileText size={28}/>}<span>{kind === "text" ? "Text post" : kind === "video" ? "Video preview unavailable" : "Image preview unavailable"}</span><small>{kind !== "text" && (item?.status === "generating" || asset?.status === "rendering" ? "Your media is still being prepared." : "Check the saved media in My Contents.")}</small></div>;
  return <div className="upload-page">
    <CreatorPageHeader title="Uploading" art="operations"><button type="button" onClick={() => onNavigate("publish")}><FolderOpen size={17}/>My Contents</button></CreatorPageHeader>
    <div className="upload-toolbar">
      <div className="upload-view-nav" role="group" aria-label="Uploading views">
        <button type="button" aria-pressed={view === "compose"} onClick={() => setView("compose")}><Upload size={16}/>Upload post</button>
        <button type="button" aria-pressed={view === "history"} onClick={() => setView("history")}><Clock3 size={16}/>Upload history <span className="upload-count">{history.length}</span></button>
      </div>
      <span className="upload-provider-label">Via Upload Post</span>
    </div>
    {error && <div className="upload-alert" role="alert">{error}</div>}{notice && <div className="upload-notice" role="status">{notice}</div>}
    {connectUrl && <a className="upload-connect-link" href={connectUrl} target="_blank" rel="noreferrer">Open account connection page <ExternalLink size={14}/></a>}
    <div className="upload-workbench" hidden={view !== "compose"}>
      <aside className="upload-account-rail" aria-labelledby="upload-accounts-title">
        <div className="upload-rail-heading"><div><h2 id="upload-accounts-title">Connected accounts</h2><p>{state ? `${state.accounts.length} connected` : loading ? "Checking connections…" : "Connections unavailable"}</p></div><button type="button" className="upload-icon-button" aria-label="Refresh accounts" title="Refresh accounts" disabled={loading || Boolean(busy)} onClick={() => void load()}><RefreshCcw size={16} className={loading ? "upload-spinning" : ""}/></button></div>
        <label className="upload-search"><Search size={16}/><span className="sr-only">Search accounts</span><input value={accountQuery} onChange={e => setAccountQuery(e.target.value)} placeholder="Search accounts"/></label>
        <p className="upload-rail-instruction">Choose one destination for this post.</p>
        <div className="upload-account-list" role="group" aria-label="Destination account">
          {loading && !state && <p className="upload-helper" role="status">Loading your accounts…</p>}
          {!loading && !state && <div className="upload-rail-empty"><Unplug size={24}/><p>Could not load accounts.</p><button type="button" onClick={() => void load()}>Try again</button></div>}
          {state && !state.accounts.length && <div className="upload-rail-empty"><Unplug size={24}/><h3>No accounts connected yet</h3><p>Add an account to publish your saved content.</p></div>}
          {filteredAccounts.map(a => <label className={`upload-destination-row ${accountId === a.id ? "selected" : ""}`} key={a.id}>
            <input type="radio" name="upload-destination" value={a.id} checked={accountId === a.id} disabled={Boolean(busy) || loading || !a.enabled || a.reauthRequired || !a.supported || Boolean(item && !supportsUpload(a.key, kind))} onChange={() => setAccountId(a.id)} aria-label={`${a.displayName} on ${a.platform}`}/>
            <span className="upload-account-symbol"><PlatformIcon platform={a.platform}/></span>
            <span className="upload-account-label"><strong>{a.displayName}</strong><small>{a.handle ? `@${a.handle.replace(/^@/, "")}` : a.platform}</small><span className={`upload-account-status ${a.reauthRequired ? "warning" : ""}`}>{accountStatus(a)}</span></span>
          </label>)}
          {state && state.accounts.length > 0 && !filteredAccounts.length && <p className="upload-helper">No accounts match your search.</p>}
        </div>
        <div className="upload-rail-actions"><button type="button" disabled={Boolean(busy)} onClick={connect}><Plus size={16}/>{busy === "connect" ? "Opening…" : "Add account"}</button><button type="button" id="upload-manage-accounts" onClick={() => setManage(true)}><Settings2 size={16}/>Manage accounts</button></div>
        {state && <p className="upload-checked">Checked {new Date(state.checkedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</p>}
      </aside>
      <section className="upload-composer" aria-labelledby="upload-content-title">
        <div className="upload-pane-heading"><div><span className="upload-eyebrow">CONTENT</span><h2 id="upload-content-title">Your post</h2></div><span className="upload-source-tag"><FolderOpen size={14}/>My Contents</span></div>
        <p className="upload-helper">Choose a saved post. Its media, caption and hashtags stay together.</p>
        {item ? <>
          <div className="upload-selected-content"><div><span className="upload-format">{kind}</span><span className={`upload-ready-state ${ready(item) ? "is-ready" : ""}`}>{ready(item) ? <CircleCheck size={14}/> : <Clock3 size={14}/>} {ready(item) ? "Ready" : item.status}</span></div><button type="button" id="upload-content-picker" onClick={() => setPickContent(true)}>Change content</button></div>
          {kind !== "text" && <div className="upload-source-media">{media()}</div>}
          <div className="upload-caption-heading"><h3>Caption & hashtags</h3><span>Saved copy</span></div>
          <div className="upload-saved-copy" tabIndex={0} aria-label="Saved caption and hashtags"><p className="upload-copy">{caption || "No publishing copy saved."}</p></div>
          <div className="upload-copy-footer"><span>{caption.length.toLocaleString()} characters</span><button type="button" onClick={() => onNavigate("publish")}>Edit in My Contents <ExternalLink size={14}/></button></div>
        </> : <button type="button" id="upload-content-picker" className="upload-content-placeholder" onClick={() => setPickContent(true)}><span className="upload-placeholder-icon"><FolderOpen size={30}/></span><strong>Choose from My Contents</strong><span>Your saved images, videos and text posts</span><span className="upload-placeholder-cta">Browse content <ArrowRight size={16}/></span></button>}
        <div className="upload-source-note"><CircleCheck size={16}/><p>{item ? "Your saved version will be used for this upload." : "No need to download and upload your files again."}</p></div>
      </section>
      <section className="upload-preview-pane" aria-labelledby="upload-preview-title">
        <div className="upload-pane-heading"><div><span className="upload-eyebrow">REVIEW</span><h2 id="upload-preview-title">Post preview</h2></div>{account && <PlatformIcon platform={account.platform}/>}</div>
        <p className="upload-helper">{account ? account.platform : "Select an account to set your destination."}</p>
        {item ? <article className="upload-post-preview"><header><span className="upload-preview-avatar">{account ? <PlatformIcon platform={account.platform}/> : <Unplug size={20}/>}</span><div><strong>{account?.displayName || "No account selected"}</strong><small>{account?.handle ? `@${account.handle.replace(/^@/, "")}` : account?.platform || "Choose an account on the left"}</small></div></header><p className="upload-copy" tabIndex={0} aria-label="Post preview caption">{caption || "No publishing copy saved."}</p>{kind !== "text" && <div className="upload-preview-media">{media(true)}</div>}</article> : <div className="upload-preview-empty"><div className="upload-preview-skeleton" aria-hidden="true"><span/><i/><i/><div><ImageIcon size={32}/></div><i/></div><p>Your post will appear here</p><small>Choose content to preview the saved version.</small></div>}
        <p className="upload-preview-footnote">Approximate preview. Final appearance varies by platform.</p>
      </section>
      <footer className="upload-review-bar"><div><strong>{account ? `Destination: ${account.displayName}` : "Choose your content and destination"}</strong><p id="upload-readiness">{unavailable || (previousUpload?.status === "failed" ? "Previous attempt failed. Review before retrying." : needsApproval ? "Approval is required in the next step." : "Ready to review. Publishing requires your confirmation.")}</p></div><button type="button" className="primary upload-submit" disabled={Boolean(unavailable) || Boolean(busy) || loading} aria-describedby="upload-readiness" onClick={() => item && account && setReview({ contentId: item.id, accountId: account.id, revision: item.copyRevision || 0, caption, accountName: account.displayName, platform: account.platform, retry: previousUpload?.status === "failed", approve: needsApproval })}>Review upload <ArrowRight size={17}/></button></footer>
    </div>
    {view === "history" && <section className="upload-section" aria-labelledby="upload-history-title"><div className="upload-pane-heading"><div><span className="upload-eyebrow">ACTIVITY</span><h2 id="upload-history-title">Upload history</h2><p className="upload-helper">Track the status of posts sent from this page.</p></div><button type="button" onClick={() => setView("compose")}><Plus size={16}/>Upload post</button></div><div className="upload-history">{history.map(({ row, upload }) => <article key={upload.id}><span className="upload-history-icon"><PlatformIcon platform={upload.platform}/></span><div><strong>{upload.accountName}</strong><p>{upload.caption || row.caption || "Saved content"}</p><small>{upload.platform} · {new Date(upload.createdAt).toLocaleString()} · {upload.status === "published" ? "Published" : upload.status === "processing" ? "Processing" : upload.status === "draft" ? "Sent to drafts" : upload.status === "failed" ? "Failed" : "Awaiting confirmation"}</small>{upload.message && <p>{upload.message}</p>}</div>{["submitting", "processing", "unknown"].includes(upload.status) && <button type="button" disabled={Boolean(busy)} onClick={() => void perform(upload.id, async () => { await request("/api/content-uploads", "PATCH", { contentId: row.id, uploadId: upload.id }); await refresh(); })}><RefreshCcw size={16}/>Refresh status</button>}{upload.postUrl && <a href={upload.postUrl} target="_blank" rel="noreferrer">View post <ExternalLink size={14}/></a>}</article>)}</div>{!history.length && <div className="upload-empty"><Clock3 size={32}/><h3>No uploads yet</h3><p>Your submitted posts and their publishing status will appear here.</p><button type="button" onClick={() => setView("compose")}>Choose your first post <ArrowRight size={16}/></button></div>}</section>}
    {pickContent && <ContentDialog title="Choose from My Contents" description="Select one saved post to upload." className="upload-picker-dialog" onClose={() => setPickContent(false)}>
      <div className="upload-picker-toolbar"><label className="upload-search"><Search size={17}/><span className="sr-only">Search saved content</span><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search saved content"/></label><div className="upload-type-filters" role="group" aria-label="Content type">{[["all", "All"], ["image", "Images"], ["video", "Videos"], ["text", "Text"]].map(([value,label]) => <button type="button" key={value} aria-pressed={contentType === value} onClick={() => setContentType(value)}>{label}</button>)}</div></div>
      <div className="upload-content-list">{filteredItems.map(row => { const contentAsset = data.assets.find(a => a.id === row.assetId); const type = row.generationType || contentAsset?.type || "text"; return <button type="button" className={`upload-content-choice ${selected === row.id ? "selected" : ""}`} key={row.id} aria-pressed={selected === row.id} onClick={() => { setSelected(row.id); setPickContent(false); }}><span className={`upload-library-media ${type === "text" ? "is-text" : ""}`}>{type === "image" && contentAsset?.assetUrl ? <img src={contentAsset.assetUrl} loading="lazy" alt=""/> : type === "video" ? <Video size={30}/> : <FileText size={30}/>}<span className="upload-format">{type}</span></span><span className="upload-library-copy"><strong>{row.caption || `Untitled ${type}`}</strong><small>{ready(row) ? "Ready to upload" : row.status}</small></span><span className="upload-choice-mark" aria-hidden="true">{selected === row.id && <Check size={15}/>}</span></button>; })}</div>
      {!items.length && <div className="upload-empty"><FolderOpen size={30}/><h3>Your content will appear here</h3><p>Create and save a post in My Contents to get started.</p><button type="button" onClick={() => onNavigate("publish")}>Go to My Contents</button></div>}
      {!!items.length && !filteredItems.length && <div className="upload-empty"><Search size={28}/><p>No content matches your search.</p><button type="button" onClick={() => { setQuery(""); setContentType("all"); }}>Clear filters</button></div>}
    </ContentDialog>}
    {manage && <ContentDialog title="Manage connected accounts" description="Choose which Upload Post connections this website can use." className="upload-manage-dialog" busy={Boolean(busy)} onClose={() => setManage(false)}>
      <div className="upload-management-toolbar"><span>{state ? `${state.accounts.length} connected` : "Accounts unavailable"}</span><button type="button" disabled={Boolean(busy)} onClick={connect}><Plus size={16}/>Add account</button></div>
      {error && <p className="upload-alert" role="alert">{error}</p>}
      {connectUrl && <a href={connectUrl} target="_blank" rel="noreferrer">Open account connection page <ExternalLink size={14}/></a>}
      {notice && <p className="upload-helper" role="status">{notice}</p>}
      {state && !state.accounts.length && <div className="upload-empty"><Unplug size={28}/><p>No accounts connected yet.</p></div>}
      <div className="upload-managed-accounts">{state?.accounts.map(a => <article className="upload-account" key={a.id}><div className="upload-account-identity"><PlatformIcon platform={a.platform}/><div><h3>{a.displayName}</h3><p>{a.platform}{a.handle ? ` · @${a.handle.replace(/^@/, "")}` : ""}</p><span className={`upload-state ${a.reauthRequired ? "warning" : ""}`}>{a.reauthRequired ? "Reconnect required" : !a.supported ? "Not supported here" : a.enabled ? "Connected · Enabled" : "Connected · Disabled"}</span></div></div><div className="upload-account-actions"><button type="button" role="switch" aria-checked={a.enabled} aria-label={`Use ${a.displayName} on this website`} disabled={Boolean(busy) || !a.supported} onClick={() => void perform(a.id, async () => { await request("/api/integrations/upload-post/accounts", "PATCH", { accountId: a.id, enabled: !a.enabled }); await load(); })}><span className="upload-toggle" aria-hidden="true"><span/></span>{a.enabled ? "Enabled" : "Disabled"}</button>{a.reauthRequired && <button type="button" disabled={Boolean(busy)} onClick={connect}>Reconnect</button>}<button type="button" disabled={Boolean(busy)} aria-label={`Remove ${a.displayName}`} onClick={() => setRemove(a)}><Unplug size={15}/>Remove</button></div></article>)}</div>
      <p className="upload-helper">Disable keeps the account connected to Upload Post. Remove disconnects it from Upload Post. Existing posts remain.</p>
      <div className="dialog-actions"><button type="button" disabled={loading || Boolean(busy)} onClick={() => void load()}><RefreshCcw size={16}/>Refresh accounts</button><button type="button" className="primary" disabled={Boolean(busy)} onClick={() => setManage(false)}>Done</button></div>
    </ContentDialog>}
    {review && <ContentDialog compact title="Confirm upload" busy={Boolean(busy)} onClose={() => setReview(null)} description={`${review.retry && review.approve ? "Approve and retry publishing" : review.retry ? "Retry publishing" : review.approve ? "Approve and publish" : "Publish now"} to ${review.accountName} on ${review.platform}.`}><p className="upload-copy">{review.caption}</p><p>{review.retry && review.approve ? "Confirm your approval of the displayed content and that you checked this account: the previous post did not appear. Retrying sends a new publishing request." : review.retry ? "Confirm you checked this account and the previous post did not appear. Retrying sends a new publishing request." : review.approve ? "This confirms your approval of the displayed content and sends it to this account immediately." : "The content will be sent to this account immediately."}</p>{error && <p role="alert">{error}</p>}<div className="dialog-actions"><button type="button" disabled={Boolean(busy)} onClick={() => setReview(null)}>Cancel</button><button type="button" className="primary" disabled={Boolean(busy)} onClick={() => void perform("upload", async () => { const result = await request("/api/content-uploads", "POST", { contentId: review.contentId, accountId: review.accountId, copyRevision: review.revision, retry: review.retry, approve: review.approve, confirm: true }); setReview(null); setNotice(result.upload.message); setView("history"); await refresh(); })}>{busy === "upload" ? "Submitting…" : review.retry && review.approve ? "Approve & retry" : review.retry ? "Confirm retry" : review.approve ? "Approve & upload now" : "Upload now"}</button></div></ContentDialog>}
    {remove && <ContentDialog compact title="Remove connected account?" busy={Boolean(busy)} onClose={() => setRemove(null)} description={`Disconnect ${remove.displayName} from Upload Post. Existing posts remain. Reconnect before uploading again.`}>{error && <p role="alert">{error}</p>}<div className="dialog-actions"><button type="button" disabled={Boolean(busy)} onClick={() => setRemove(null)}>Cancel</button><button type="button" className="primary" disabled={Boolean(busy)} onClick={() => void perform("remove", async () => { await request("/api/integrations/upload-post/accounts", "DELETE", { accountId: remove.id, confirm: true }); setRemove(null); await load(); setNotice("Account disconnected from Upload Post."); })}>Disconnect account</button></div></ContentDialog>}
  </div>;
}
