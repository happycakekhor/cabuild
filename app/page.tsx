"use client";
import StatusToast, { useStatusToast } from "@/components/status-toast";
import KieModelBalances from "@/components/kie-model-balances";
import { BRIEF_MODELS, type BriefModelId } from "@/lib/kie-models";
import type { CreateModelCatalog } from "@/lib/create-models";
import { createContentDraftKey, readCreateContentDraft, writeCreateContentDraft, clearCreateContentDraft } from "@/lib/create-content-draft";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { flushSync } from "react-dom";
import { parseResearchQuery } from "@/lib/research-query";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  BarChart3,
  Bug,
  CalendarDays,
  Clock3,
  SlidersHorizontal,
  Cpu,
  ImageIcon,
  Check,
  Pencil,
  ExternalLink,
  Eye,
  FileText,
  Film,
  FolderOpen,
  Globe,
  Mic,
  Lightbulb,
  LayoutGrid,
  List,
  Megaphone,
  Palette,
  Info,
  Plus,
  Radar,
  RefreshCcw,
  RotateCcw,
  Search,
  Settings,
  Sparkles,
  UserRound,
  Wand2
} from "lucide-react";
import PageIntro from "@/components/page-intro";
import CreatorPageHeader from "@/components/creator-page-header";
import UploadPanel from "@/components/upload-panel";
import SettingsPanel from "@/components/settings-panel";
import SocialAuditPanel from "@/components/social-audit-panel";
import AnalyticsPanel from "@/components/analytics-panel";
import ContentDialog from "@/components/content-dialog";
import ChoiceButtons, { AspectRatioIcon } from "@/components/choice-buttons";
import PlatformIcon from "@/components/platform-icon";
import ContentInfo, { type ContentCopyDraft } from "@/components/content-info";
import CreatorFilterSelect from "@/components/creator-filter-select";
import ContentOutputCard from "@/components/content-output-card";
import { contentPresentation } from "@/lib/content-presentation";
import AutomationLibrary from "@/components/automation-library";
import AutomationFormatControls from "@/components/automation-format-controls";
import AutomationTypeTabs from "@/components/automation-type-tabs";
import AutomationScheduleEditor, { AutomationScheduleProvider, AutomationScheduleSummary } from "@/components/automation-schedule-editor";
import { normalizeAutomationSchedule } from "@/lib/automation-schedule";
import AutomationResearchEditor from "@/components/automation-research-editor";
import AutomationSelect from "@/components/automation-select";
import CreationAssets from "@/components/creation-assets";
import PersonaPreview from "@/components/persona-preview";
import PersonaMark from "@/components/persona-mark";
import { browserHistoryIndex, useLeaveWarning } from "@/lib/use-leave-warning";
import { subscribeHistoryGuard } from "@/components/history-guard";
import { notifyCreditUsage } from "@/lib/credit-refresh";
import { contentCreatorQueue } from "@/lib/content-origin";
import GlobalHeader from "@/components/global-header";
import WelcomeHome from "@/components/welcome-home";
import PageMotion from "@/components/page-motion";
import ResearchMotion from "@/components/research-motion";
import type { Asset, AutomationJob, AutomationRule, AutomationSourceRun, AutomationSourceWatcher, BrandKit, Brief, Competitor, CompetitorResult, Opportunity, Platform, PromptTemplates, PublishItem, SocialAudit, Workspace } from "@/lib/types";
import type { PersonaMediaAsset, PersonaProfile } from "@/lib/types";
import { appendPersonaContext, buildPersonaContext } from "@/lib/persona";

type AppData = {
  user: { id: string; email: string; name: string; role: string };
  workspace: Workspace;
  brandKit: BrandKit;
  personaProfile: PersonaProfile;
  competitors: Competitor[];
  competitorResults: CompetitorResult[];
  socialAudits: SocialAudit[];
  connectedSocialAccounts: {
    platform: Platform;
    handle: string;
    displayName: string;
    imageUrl?: string;
    reauthRequired?: boolean;
    url: string;
  }[];
  opportunities: Opportunity[];
  briefs: Brief[];
  assets: Asset[];
  publishQueue: PublishItem[];
  automationRules: AutomationRule[];
  automationJobs: AutomationJob[];
  automationSourceWatchers: AutomationSourceWatcher[];
  automationSourceRuns: AutomationSourceRun[];
  promptTemplates: PromptTemplates;
  researchScans: {
    id: string;
    url: string;
    query?: string;
    dimensions?: {
      actorSources?: string[];
      contentTypes?: string[];
      formats?: string[];
      contentType?: string;
      uploadDate?: string;
      sourceOwnershipFilter?: string;
    };
    platform: Platform;
    minViews: number;
    resultIds: string[];
    createdAt: string;
    completedAt?: string;
    status?: "running" | "done" | "failed";
    source: "apify" | "cache" | "fallback";
    apifyRunId?: string;
    apifyDatasetId?: string;
    apifyActorId?: string;
    error?: string;
  }[];
  activity: { id: string; message: string; createdAt: string }[];
  debugLogs: {
    id: string;
    action: string;
    label: string;
    status: "started" | "success" | "failed" | "info";
    provider?: "apify" | "kie" | "upload-post" | "local" | "system";
    prompt?: string;
    details?: Record<string, unknown>;
    error?: string;
    createdAt: string;
  }[];
};

const platforms: Platform[] = ["TikTok", "Instagram", "LinkedIn", "Facebook", "X"];
const researchActors = [
  { id: "instagram", label: "Instagram" },
  { id: "tiktok", label: "TikTok" },
  { id: "youtube", label: "YouTube" },
  { id: "facebook", label: "Facebook" },
  { id: "linkedin", label: "LinkedIn" }
] as const;
const researchContentTypes = [
  { id: "", label: "All types", description: "All supported formats for this platform" },
  { id: "instagram-reels", label: "Reels", description: "Instagram Reels returned by the Instagram actor" },
  { id: "instagram-posts", label: "Posts", description: "Instagram feed posts returned by the Instagram actor" },
  { id: "article", label: "Articles", description: "LinkedIn Pulse or article-style results" }
] as const;
const researchContentTypeByPlatform: Record<string, string[]> = {
  instagram: ["instagram-reels", "instagram-posts"],
  tiktok: [],
  youtube: [],
  facebook: [],
  linkedin: ["article"]
};
type IntegrationData = Record<string, { configured?: boolean; ok?: boolean; status?: number; error?: string; baseUrl?: string; actor?: string }>;
type PendingPlan = { title: string; description: string; startedAt: number };
type PendingGeneration = { title: string; description: string; kind: GenerationKind; model: string; startedAt: number };
type PlanDraft = {
  topic?: string;
  format?: string;
  description?: string;
  videoPrompt?: string;
  duration?: number | string;
  hooks?: string;
  outline?: string;
  shotList?: string;
  creativeNotes?: string;
  caption?: string;
  hashtags?: string;
  optimalTime?: string;
  expectedPerformance?: string;
};

type GenerationKind = "video" | "image" | "text";
type CreateContentInitial = {
  sourceLabel: string;
  sourceTitle: string;
  sourceDescription: string;
  kind: GenerationKind;
  model?: string;
  duration?: number | string;
  aspectRatio?: string;
  prompt: string;
  caption: string;
  hashtags: string;
  platform?: Platform;
  sourceResultId?: string;
  sourceUrl?: string;
  sourceTitleUrl?: string;
  sourceThumbnailUrl?: string;
  sourceMediaUrl?: string;
  sourceMediaType?: "video" | "image" | "unknown";
};

type SourceMediaPreview = {
  title: string;
  platform?: Platform | string;
  sourceUrl?: string;
  thumbnailUrl?: string;
  mediaUrl?: string;
  mediaType?: "video" | "image" | "unknown";
  description?: string;
};

function proxiedMediaUrl(url?: string) {
  if (!url) return "";
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    if (host.includes("cdninstagram.com") || host.includes("fbcdn.net")) return `/api/media-proxy?url=${encodeURIComponent(url)}`;
  } catch {
    return url;
  }
  return url;
}

function renderTemplate(template: string, values: Record<string, string>) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => values[key] || "");
}

function researchResultKind(item: CompetitorResult): GenerationKind {
  if (item.mediaType === "image") return "image";
  if (item.mediaType === "video") return "video";
  if (item.platform === "LinkedIn" || item.platform === "X") return "text";
  const text = `${item.title} ${item.description || ""} ${item.url}`.toLowerCase();
  if (/(image|photo|carousel|graphic)/.test(text)) return "image";
  if (/(video|reel|short|watch|tiktok|youtube)/.test(text)) return "video";
  return item.platform === "Instagram" || item.platform === "Facebook" ? "image" : "video";
}

function researchAssetInstruction(kind: GenerationKind) {
  if (kind === "text") return "";
  const media = kind === "image" ? "image" : "video";
  if (kind === "image") return `If the user attaches logo/person references in Assets, use only those attached assets to replace the original logo/person in the ${media}. If no matching user attachment is provided, remove the original logo and change the person instead of copying the original identity.`;
  return `If the user attaches logo/person/audio references in Assets, use only those attached assets to replace the original logo/person/audio in the ${media}. If no matching user attachment is provided, remove the original logo, change the person, and replace or change the audio instead of copying the original identity/audio.`;
}

function withSelectedVideoDuration(prompt: string, kind: GenerationKind, duration: number | string | undefined) {
  if (kind !== "video" || !duration) return prompt;
  const line = `the video duration is supposed to be ${duration}s`;
  const withoutExisting = prompt.replace(/(?:^|\n)\s*the video duration is supposed to be \d+\s*s\.?\s*/i, "\n").trim();
  return `${withoutExisting}\n\n${line}`;
}

function createInitialFromResearchResult(item: CompetitorResult, templates: PromptTemplates, persona?: PersonaProfile): CreateContentInitial {
  const kind = researchResultKind(item);
  const sourceMediaUrl = item.mediaUrl || item.thumbnailUrl || item.url;
  const model = kind === "image" ? "gpt-image-2" : kind === "text" ? "gemini-3.5-flash" : "seedance-2.0";
  const duration = kind === "video" ? closestDuration(item.duration || 8, durationOptionsForModel(model)) : undefined;
  const template = kind === "image" ? templates.researchImageRecreate : kind === "text" ? templates.researchTextRecreate : templates.researchVideoRecreate;
  const personaContext = buildPersonaContext(persona);
  const renderedPersonaContext = personaContext ? `Persona context:\n${personaContext}` : "";
  const basePrompt = kind === "text"
    ? renderTemplate(template, {
      sourceMediaUrl,
      sourceUrl: item.url,
      sourceTitle: item.title,
      sourceDescription: item.description || "",
      durationLine: "",
      assetInstruction: "",
      personaContext: renderedPersonaContext
    })
    : renderTemplate(template, {
      sourceMediaUrl,
      sourceUrl: item.url,
      sourceTitle: item.title,
      sourceDescription: item.description || "",
      durationLine: kind === "video" && duration ? `the video duration is supposed to be ${duration}s` : "",
      assetInstruction: researchAssetInstruction(kind),
      personaContext: renderedPersonaContext
    });
  const prompt = withSelectedVideoDuration(appendPersonaContext(basePrompt, personaContext), kind, duration);
  return {
    sourceLabel: "Research result",
    sourceTitle: item.title,
    sourceDescription: item.description || `${item.platform} result with ${compact(item.views)} views.`,
    kind,
    model,
    duration,
    aspectRatio: kind === "image" ? "1:1" : "9:16",
    prompt,
    caption: item.description || item.title,
    hashtags: "",
    platform: [...platforms, "YouTube" as Platform].find(platform => platform.toLowerCase() === item.platform.toLowerCase()) || item.platform,
    sourceResultId: item.id,
    sourceUrl: item.url,
    sourceThumbnailUrl: item.thumbnailUrl,
    sourceMediaUrl: item.mediaUrl,
    sourceMediaType: item.mediaType
  };
}

async function post(action: string, payload: Record<string, unknown> = {}) {
  const chargeable = /generate|refine|autoFill|startAsset/i.test(action) || ["scanResearchUrl", "scanKeywordResearch", "runAutomationNow", "runSourceWatcherNow"].includes(action);
  try {
  const res = await fetch("/api/social", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...payload })
  });
  if (!res.ok) throw new Error((await res.json()).error || "Request failed");
  const result = await res.json();
  if (action === "pollAsset" && ["ready", "failed", "done"].includes(result?.status)) notifyCreditUsage();
  return result;
  } finally { if (chargeable) notifyCreditUsage(); }
}

export default function Home() {
  const router = useRouter();
  const [data, setData] = useState<AppData | null>(null);
  const [screen, setScreen] = useState("home");
  const { toast, setToast } = useStatusToast();
  const [integrations, setIntegrations] = useState<IntegrationData | null>(null);
  const [pendingGeneration, setPendingGeneration] = useState<PendingGeneration | null>(null);
  const [createSourceId, setCreateSourceId] = useState<string | null>(null);
  const [composerMounted, setComposerMounted] = useState(false);
  const [generationVersion, setGenerationVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [personaEditing, setPersonaEditing] = useState(false);
  const [settingsEditing, setSettingsEditing] = useState(false);
  const [contentCopyEditing, setContentCopyEditing] = useState(false);
  const { confirmLeave, shouldWarn, open: leaveDialogOpen, answerLeave } = useLeaveWarning(personaEditing || settingsEditing || contentCopyEditing);
  const historyIndex = useRef(0);
  const restoringHistory = useRef(false);
  const pendingHistoryTarget = useRef<number | null>(null);
  const approvedHistoryTarget = useRef<number | null>(null);

  const navigateScreen = useCallback(async (nextScreen: string, sourceId?: string) => {
    const nextUrl = nextScreen === "home" ? "/" : nextScreen === "create" ? `/?view=create${sourceId ? `&source=${encodeURIComponent(sourceId)}` : ""}` : `/?view=${encodeURIComponent(nextScreen)}`;
    if (`${window.location.pathname}${window.location.search}${window.location.hash}` !== nextUrl) {
      if (!await confirmLeave()) return;
      window.history.pushState({ ...window.history.state, creatorIndex: ++historyIndex.current }, "", nextUrl);
    }
    if (nextScreen === "create") { setCreateSourceId(sourceId || null); setComposerMounted(true); }
    setScreen(nextScreen);
    document.querySelector<HTMLElement>(".main")?.scrollTo({ top: 0, behavior: "auto" });
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [confirmLeave]);

  const previousScreen = useRef(screen);
  useEffect(() => {
    if (loading) return;
    if (screen === "create") {
      const heading = document.querySelector<HTMLElement>(".create-route h1");
      if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
    } else if (screen === "publish" && previousScreen.current === "create") {
      document.getElementById("content-editor-toggle")?.focus({ preventScroll: true });
    }
    previousScreen.current = screen;
  }, [screen, loading]);
  async function refresh() {
    const res = await fetch("/api/app", { cache: "no-store" });
    if (res.status === 401) {
      setData(null);
      setLoading(false);
      router.replace("/login");
      return;
    }
    const snapshot = await res.json() as AppData;
    setData(current => {
      if (!current || current.workspace.id !== snapshot.workspace.id) return snapshot;
      // A poll started before Save must not restore older publishing copy.
      return { ...snapshot, publishQueue: snapshot.publishQueue.map(item => {
        const saved = current.publishQueue.find(row => row.id === item.id);
        if (!saved || (saved.copyRevision || 0) <= (item.copyRevision || 0)) return item;
        return { ...item, caption: saved.caption, hashtags: saved.hashtags, copyRevision: saved.copyRevision, copyUpdatedAt: saved.copyUpdatedAt,
          approvalStatus: saved.approvalStatus, approvedAt: saved.approvedAt,
          ...(saved.assetUrl?.startsWith("data:text/plain") ? { assetUrl: saved.assetUrl } : {}) };
      }) };
    });
    setLoading(false);
    fetch("/api/integrations", { cache: "no-store" })
      .then((health) => (health.ok ? health.json() : null))
      .then(setIntegrations)
      .catch(() => setIntegrations(null));
  }

  useEffect(() => {
    refresh();
  }, []);

  useEffect(() => {
    const normalViews = new Set(["audit", "persona", "research", "create", "publish", "upload", "automation", "analyse", "logs", "settings", "account"]);
    const applyLocation = () => {
      const params = new URLSearchParams(window.location.search);
      const requested = params.get("view");
      const view = requested === "publish" && params.get("compose") === "1" ? "create" : requested;
      if (view === "create") {
        setCreateSourceId(params.get("source")); setComposerMounted(true);
        if (requested === "publish") { params.set("view", "create"); params.delete("compose"); window.history.replaceState(window.history.state, "", `/?${params.toString()}`); }
      }
      setScreen(view && normalViews.has(view) ? view : "home");
    };
    historyIndex.current = browserHistoryIndex() ?? window.history.state?.creatorIndex ?? 0;
    window.history.replaceState({ ...window.history.state, creatorIndex: historyIndex.current }, "");
    const syncView = (event: PopStateEvent) => {
      const nextIndex = browserHistoryIndex() ?? event.state?.creatorIndex ?? historyIndex.current - 1;
      if (restoringHistory.current && nextIndex === historyIndex.current) {
        restoringHistory.current = false;
        // The router never left this entry. Do not restore its older cached tree.
        event.stopImmediatePropagation();
        const target = pendingHistoryTarget.current;
        pendingHistoryTarget.current = null;
        if (target !== null) void confirmLeave().then(leave => {
          if (!leave) return;
          approvedHistoryTarget.current = target;
          window.history.go(target - historyIndex.current);
        });
        return;
      }
      restoringHistory.current = false;
      if (approvedHistoryTarget.current !== nextIndex && shouldWarn()) {
        // Keep Next's router from unmounting this editor before history is restored.
        event.stopImmediatePropagation();
        restoringHistory.current = true;
        pendingHistoryTarget.current = nextIndex;
        window.history.go(historyIndex.current - nextIndex || 1);
        return;
      }
      approvedHistoryTarget.current = null;
      historyIndex.current = nextIndex;
      applyLocation();
    };
    applyLocation();
    return subscribeHistoryGuard(syncView);
  }, [confirmLeave, shouldWarn]);

  useEffect(() => {
    if (!pendingGeneration || !data?.publishQueue.length) return;
    const pendingStartedAt = pendingGeneration.startedAt - 30000;
    const hasNewQueueItem = contentCreatorQueue(data.publishQueue, data.assets).some((item) => new Date(item.createdAt || item.scheduledAt).getTime() >= pendingStartedAt);
    if (hasNewQueueItem) setPendingGeneration(null);
  }, [data?.publishQueue, data?.assets, pendingGeneration]);

  async function saveContentCopy(id: string, draft: ContentCopyDraft): Promise<PublishItem> {
    const response = await fetch(`/api/contents/${encodeURIComponent(id)}/copy`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draft) });
    const result = await response.json();
    if (result.item) setData(current => current ? { ...current, publishQueue: current.publishQueue.map(item => item.id === id ? result.item : item) } : current);
    if (!response.ok) throw new Error(result.error || "Could not save. Your edits are still here.");
    return result.item;
  }

  async function run(action: string, payload: Record<string, unknown> = {}, message = "Updated") {
    try {
      const result = await post(action, payload);
      await refresh();
      setToast(message);
      return result;
    } catch (error) {
      await refresh();
      setToast(error instanceof Error ? error.message : "Action failed", "error");
      return null;
    }
  }

  if (loading) return <div className="loading">Loading ContentAgent Social...</div>;

  if (!data) return <div className="loading">Redirecting to sign in...</div>;

  return (
    <div className={`app-shell ${screen === "home" ? "home-shell" : "workspace-shell"}`}>
      <StatusToast toast={toast} onDismiss={() => setToast(null)} />
      {leaveDialogOpen && <ContentDialog title="Leave without saving?" description="Your unsaved edits will be discarded. Your saved information will stay unchanged." onClose={() => answerLeave(false)}>
        <div className="dialog-actions"><button type="button" autoFocus onClick={() => answerLeave(false)}>Keep editing</button><button type="button" className="primary" onClick={() => answerLeave(true)}>Discard changes and leave</button></div>
      </ContentDialog>}
      <main className={`main ${screen === "research" ? "research-screen" : ""}`}>
        <header className="topbar">
          <GlobalHeader
            activeMode={screen === "home" || screen === "account" || screen === "settings" ? null : "normal"}
            activePage={screen}
            initialAccount={data.user}
            initialWorkspaceCredits={data.workspace.credits}
            onBeforeLeave={confirmLeave}
            onHomeNavigate={() => navigateScreen("home")}
            onNormalNavigate={navigateScreen}
          />
        </header>

        <PageMotion pageKey={screen}>
        {screen === "home" ? (
          <section className="panel active">
            <HomePanel data={data} setScreen={navigateScreen} openDrama={() => router.push("/drama-studio?step=1")} />
          </section>
        ) : (
          <div className="workspace-content-frame normal-workspace-frame">
            <section className="panel active">
              {screen === "audit" && <SocialAuditPanel data={data} run={run} onNavigate={navigateScreen} />}
              {screen === "persona" && <PersonaPanel data={data} run={run} onEditingChange={setPersonaEditing} />}
              {screen === "research" && <IntelligencePanel data={data} run={run} refresh={refresh} setDirectCreateInitial={(initial) => { void navigateScreen("create", initial.sourceResultId); }} />}
              {(screen === "create" || screen === "publish") && <div className="content-workspace">
                <div className="create-route" hidden={screen !== "create"}>
                  <CreatorPageHeader title="Create Content" art="create"><button type="button" onClick={() => navigateScreen("publish")}><ArrowLeft size={17}/>Back to My Contents</button></CreatorPageHeader>
                  {composerMounted && <CreateContentPanel key={`${data.user.id}:${data.workspace.id}:${createSourceId || "direct"}`} sourceId={createSourceId} data={data} run={run} onClose={() => navigateScreen("publish")} onComplete={() => {setComposerMounted(false);setCreateSourceId(null);setGenerationVersion(version=>version+1);void navigateScreen("publish");}} setPendingGeneration={setPendingGeneration} />}
                </div>
                <div hidden={screen !== "publish"}><PublishPanel active={screen === "publish"} onEditingChange={setContentCopyEditing} data={data} run={run} onSaveCopy={saveContentCopy} pendingGeneration={pendingGeneration} generationVersion={generationVersion} onCreate={() => navigateScreen("create", composerMounted ? createSourceId || undefined : undefined)} /></div>
              </div>}
              {screen === "drama" && <DramaWorkspacePanel src="/drama-studio" title="Drama Studio" refresh={refresh} />}
              {screen === "asset-library" && <DramaWorkspacePanel src="/drama-studio/assets" title="Asset Library" refresh={refresh} />}
              {screen === "upload" && <UploadPanel key={data.workspace.id} data={data} refresh={refresh} onNavigate={navigateScreen} />}
              {screen === "automation" && <AutomationPanel data={data} run={run} refresh={refresh} />}
              {screen === "analyse" && <AnalyticsPanel data={data} onNavigate={navigateScreen} />}
              {screen === "logs" && <LogPanel data={data} />}
              {screen === "account" && <AccountPanel data={data} />}
              {screen === "settings" && <SettingsPanel data={data} run={run} integrations={integrations} confirmLeave={confirmLeave} onDirtyChange={setSettingsEditing} />}
            </section>
            <span className="workspace-rail-balance" aria-hidden="true" />
          </div>
        )}
        </PageMotion>
      </main>

    </div>
  );
}



function AnimatedDots({ label }: { label: string }) {
  const [count, setCount] = useState(1);
  useEffect(() => {
    const timer = window.setInterval(() => setCount((value) => value % 3 + 1), 420);
    return () => window.clearInterval(timer);
  }, []);
  return <span className="animated-dots">{label}<span className="dot-slot">{".".repeat(count)}</span></span>;
}

function HomePanel({ data, setScreen, openDrama }: { data: AppData; setScreen: (s: string) => void; openDrama: () => void }) {
  return <WelcomeHome data={data} onNavigate={setScreen} onDrama={openDrama} />;
}

function HealthMetric({ tone, value, label, sub }: { tone: "blue" | "green" | "amber" | "purple"; value: string | number; label: string; sub: ReactNode }) {
  return (
    <div className="health-metric">
      <div className={`health-icon ${tone}`} />
      <strong>{value}</strong>
      <span>{label}</span>
      <small>{sub}</small>
    </div>
  );
}

function listValue(items?: string[]) {
  return (items || []).join(", ");
}

async function uploadReferenceFile(role: ReferenceRole, file: File): Promise<GenerationAssetReference> {
  const form = new FormData();
  form.set("role", role);
  form.set("file", file);
  const res = await fetch("/api/uploads", { method: "POST", body: form });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || `Upload failed for ${file.name}`);
  return {
    role,
    fileName: String(json.fileName || file.name),
    url: String(json.url || ""),
    storageKey: String(json.storageKey || ""),
    contentType: String(json.contentType || file.type || "")
  };
}

function PersonaMediaLibrary({ assets, onChange, onUploadingChange }: { assets: PersonaMediaAsset[]; onChange: (assets: PersonaMediaAsset[]) => void; onUploadingChange: (uploading: boolean) => void }) {
  const [uploadingRole, setUploadingRole] = useState<ReferenceRole | "">("");
  const [uploadError, setUploadError] = useState<{ role: ReferenceRole; message: string } | null>(null);
  const addAsset = async (role: ReferenceRole, file?: File | null) => {
    if (!file?.name) return;
    setUploadingRole(role);
    setUploadError(null);
    onUploadingChange(true);
    try {
      const uploaded = await uploadReferenceFile(role, file);
      const asset: PersonaMediaAsset = {
        id: `pmedia_${Date.now()}_${Math.random().toString(16).slice(2)}`,
        role,
        label: uploaded.fileName,
        fileName: uploaded.fileName,
        url: uploaded.url || "",
        storageKey: uploaded.storageKey,
        contentType: uploaded.contentType,
        createdAt: new Date().toISOString()
      };
      if (role === "logo" || role === "avatar/persona" || role === "audio") onChange([...assets.filter((item) => item.role !== role), asset]);
      else onChange([...assets, asset]);
    } catch (error) {
      setUploadError({ role, message: error instanceof Error ? error.message : "Upload failed. Please try again." });
    } finally {
      setUploadingRole("");
      onUploadingChange(false);
    }
  };
  const updateLabel = (id: string, label: string) => onChange(assets.map((item) => item.id === id ? { ...item, label } : item));
  const remove = (id: string) => onChange(assets.filter((item) => item.id !== id));
  const roles: ReferenceRole[] = ["logo", "avatar/persona", "product photo", "audio"];
  return (
    <div className="persona-media-library persona-media-slots">
      {roles.map(role => {
        const items = assets.filter(asset => asset.role === role);
        const label = referenceLabelForRole(role);
        return <section className="persona-media-slot" key={role} aria-label={`${label} reference`}>
          <h3>{role === "audio" ? <Mic size={18} /> : role === "logo" ? <Sparkles size={18} /> : role === "avatar/persona" ? <UserRound size={18} /> : <Palette size={18} />}{role === "product photo" ? "Product photos" : label}</h3>
          <div className="persona-slot-assets">
            {items.map(asset => <div className="persona-media-item" key={asset.id}>
              {asset.contentType?.startsWith("audio/") || asset.role === "audio" ? <audio controls preload="none" src={asset.url} aria-label={asset.label || asset.fileName} /> : <img src={asset.url} alt={asset.label || asset.fileName} />}
              <label>Label<input aria-label={`${label} label`} value={asset.label} onChange={event => updateLabel(asset.id, event.target.value)} /></label>
              <div className="persona-slot-file"><small>{asset.fileName}</small><button type="button" aria-label={`Remove ${asset.label || asset.fileName}`} onClick={() => remove(asset.id)}>Remove</button></div>
            </div>)}
            {!items.length && <div className="persona-slot-empty">Empty</div>}
          </div>
          <label className="persona-slot-upload">
            <input type="file" aria-label={`${items.length && role !== "product photo" ? "Replace" : "Upload"} ${label}`} accept={role === "audio" ? "audio/*" : "image/*"} onChange={event => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; void addAsset(role, file); }} />
            {uploadingRole === role ? "Uploading…" : items.length ? role === "product photo" ? "Add photo" : "Replace" : "Upload"}
          </label>
          {uploadError?.role === role && <p role="alert" className="provider-error">{uploadError.message}</p>}
        </section>;
      })}
    </div>
  );
}

function PersonaPanel({ data, run, onEditingChange }: { data: AppData; run: (a: string, p?: Record<string, unknown>, m?: string) => Promise<any>; onEditingChange: (editing: boolean) => void }) {
  const [mode, setMode] = useState<"preview" | "edit">("preview");
  const [editVersion, setEditVersion] = useState(0);
  const [saving, setSaving] = useState(false);
  const [mediaUploading, setMediaUploading] = useState(false);
  const [draftCompletion, setDraftCompletion] = useState<number | null>(null);
  const [showAutofill, setShowAutofill] = useState(false);
  const [autoFilling, setAutoFilling] = useState(false);
  const [autofillError, setAutofillError] = useState("");
  const autofillBusy = useRef(false);
  const [autofillDraft, setAutofillDraft] = useState<PersonaProfile | null>(null);
  const persona = autofillDraft || data.personaProfile;
  useEffect(() => () => onEditingChange(false), [onEditingChange]);
  const cancelEdits = () => { onEditingChange(false); setDraftCompletion(null); setAutofillDraft(null); setMediaAssets(data.personaProfile.mediaAssets || []); setEditVersion(version => version + 1); setMode("preview"); requestAnimationFrame(() => document.getElementById("edit-persona")?.focus()); };
  const storedMediaAssets = JSON.stringify(persona.mediaAssets || []);
  const [mediaAssets, setMediaAssets] = useState<PersonaMediaAsset[]>(persona.mediaAssets || []);
  useEffect(() => {
    // A failed action refreshes app data; an identical response must keep local edits.
    setMediaAssets(JSON.parse(storedMediaAssets) as PersonaMediaAsset[]);
  }, [persona.updatedAt, storedMediaAssets]);
  const completionChecks = [
    persona.displayName,
    persona.role,
    persona.company,
    persona.primaryAudience,
    persona.audienceInsight,
    persona.voiceStyle,
    persona.writingSamples.length
  ];
  const completion = Math.round((completionChecks.filter(Boolean).length / completionChecks.length) * 100);
  const save = async (form: FormData) => {
    form.set("mediaAssets", JSON.stringify(mediaAssets));
    Object.entries(persona.sourceUrls).forEach(([key, value]) => form.set(key + "Url", value));
    setSaving(true);
    try {
      const result = await run("updatePersonaProfile", Object.fromEntries(form.entries()), "Persona saved");
      if (result) {
        onEditingChange(false); setDraftCompletion(null); setAutofillDraft(null); setMode("preview");
        requestAnimationFrame(() => document.getElementById("edit-persona")?.focus({ preventScroll: false }));
      }
    } finally { setSaving(false); }
  };
  const autoFill = async (form: HTMLFormElement) => {
    if (autofillBusy.current) return;
    const values = Object.fromEntries(new FormData(form).entries());
    if (!Object.values(values).some(value => String(value).trim())) {
      setAutofillError("Add at least one public profile or website URL.");
      return;
    }
    autofillBusy.current = true;
    setAutoFilling(true);
    setAutofillError("");
    try {
      const result = await run("autoFillPersonaProfile", { ...values, previewOnly: true }, "Persona draft prepared. Save to apply your changes.");
      if (result) { onEditingChange(true); setDraftCompletion(null); setAutofillDraft({ ...result, mediaAssets }); setEditVersion(version => version + 1); setShowAutofill(false); }
      else setAutofillError("We couldn’t auto-fill your profile. Your URLs are still here; please try again.");
    } finally { autofillBusy.current = false; setAutoFilling(false); }
  };
  return (
    <div className="persona-page">
      <CreatorPageHeader title={mode === "edit" ? "Edit Persona" : "Persona"} art="identity"><span className="last-upd">{data.personaProfile.updatedAt ? `Updated ${new Date(data.personaProfile.updatedAt).toLocaleString()}` : "Not saved yet"}</span>{mode === "preview" && <div className="persona-profile-actions"><div className="profile-completion"><span>Profile completion<b>{completion}%</b></span><progress value={completion} max={100} aria-label="Profile completion" /></div><button id="edit-persona" type="button" className="primary" onClick={() => setMode("edit")}><Pencil size={16} />Edit persona</button></div>}
      </CreatorPageHeader>

      {showAutofill && <ContentDialog title="Auto-fill persona" description="Use your public profiles to build your persona. Review the results before creating content." busy={autoFilling} onClose={() => setShowAutofill(false)}>
        <form onSubmit={event => { event.preventDefault(); void autoFill(event.currentTarget); }} className="persona-autofill-form">
          <p className="autofill-notice">Auto-fill updates this draft. Review the results and press Save persona to apply them.</p>
          <fieldset disabled={autoFilling} className="grid two">
            <label>LinkedIn<input name="linkedinUrl" defaultValue={persona.sourceUrls.linkedin} placeholder="linkedin.com/in/yourname" /></label>
            <label>Facebook<input name="facebookUrl" defaultValue={persona.sourceUrls.facebook || ""} placeholder="facebook.com/yourprofile" /></label>
            <label>Website<input name="websiteUrl" defaultValue={persona.sourceUrls.website} placeholder="yourcompany.com" /></label>
            <label>Instagram<input name="instagramUrl" defaultValue={persona.sourceUrls.instagram} placeholder="instagram.com/yourhandle" /></label>
            <label>X / Twitter<input name="xUrl" defaultValue={persona.sourceUrls.x} placeholder="x.com/yourhandle" /></label>
          </fieldset>
          {autofillError && <p role="alert" className="provider-error">{autofillError}</p>}
          <div className="dialog-actions"><button type="button" disabled={autoFilling} onClick={() => setShowAutofill(false)}>Cancel</button><button type="submit" className="primary" disabled={autoFilling}>{autoFilling ? <AnimatedDots label="Auto-filling persona" /> : "Auto-fill persona"}</button></div>
        </form>
      </ContentDialog>}
      {mode === "preview" && <PersonaPreview persona={data.personaProfile} />}
      <div hidden={mode !== "edit"} className="persona-edit-layout persona-editor">
      <form key={(persona.updatedAt || "unsaved") + editVersion} onSubmit={event => { event.preventDefault(); void save(new FormData(event.currentTarget)); }} onChange={event => {
        onEditingChange(true);
        const values = new FormData(event.currentTarget);
        const fields = ["displayName", "role", "company", "primaryAudience", "audienceInsight", "voiceStyle", "writingSamples"];
        setDraftCompletion(Math.round(fields.filter(field => String(values.get(field) || "").trim()).length / fields.length * 100));
      }} className="persona-setup">
        <div className="persona-editor-actions">
          <span className="persona-save-hint">Changes apply when you save.</span>
          <div className="persona-profile-actions">
            <div className="profile-completion"><span>Profile completion<b>{draftCompletion ?? completion}%</b></span><progress value={draftCompletion ?? completion} max={100} aria-label="Profile completion" /></div>
            <div className="row-actions"><button type="button" disabled={saving || autoFilling || mediaUploading} onClick={cancelEdits}>Cancel</button><button className="primary" type="submit" disabled={saving || autoFilling || mediaUploading}><Check size={16} />{saving ? "Saving…" : "Save persona"}</button></div>
          </div>
        </div>
        <fieldset className="persona-edit-fields" disabled={saving || autoFilling || mediaUploading}>
          <div className="persona-editor-top">
            <section className="persona-editor-image" aria-label="Profile image">
              <PersonaMark persona={{ ...persona, mediaAssets }} />
              <button id="persona-autofill-trigger" type="button" onClick={() => { setAutofillError(""); setShowAutofill(true); }}><Sparkles size={16} />Auto-fill</button>
            </section>
            <div className="persona-advanced" id="persona-profile" tabIndex={-1}>
              <h2 className="persona-section-title"><span className="persona-section-icon"><UserRound size={22} aria-hidden="true" /></span>Core profile</h2>
              <div className="grid two">
                <label className="persona-name-field">Display name<input name="displayName" defaultValue={persona.displayName} placeholder="Sean C" /></label>
                <label className="persona-company-field">Company<input name="company" defaultValue={persona.company} placeholder="ContentAgent" /></label>
              </div>
              <label>Role<input name="role" defaultValue={persona.role} placeholder="Founder / CEO" /></label>
              <label>Company one-liner<input name="companyOneLiner" defaultValue={persona.companyOneLiner} placeholder="We help SMEs automate ops with AI" /></label>
            </div>
          </div>
            <div className="persona-advanced" id="persona-voice" tabIndex={-1}>
              <h2 className="persona-section-title"><span className="persona-section-icon"><Megaphone size={22} aria-hidden="true" /></span>Audience and voice</h2>
              <div className="grid two">
                <label>Primary audience<input name="primaryAudience" defaultValue={persona.primaryAudience} placeholder="SME owners and operators in SEA" /></label>
                <label>Voice style<input name="voiceStyle" defaultValue={persona.voiceStyle} placeholder="friendly, practical, slightly humorous" /></label>
                <label>Audience insight<textarea name="audienceInsight" defaultValue={persona.audienceInsight} placeholder="They want automation wins, but worry about cost, complexity, and disruption." /></label>
                <label>Content language<select name="contentLanguage" defaultValue={persona.contentLanguage}><option>English only</option><option>English + BM</option><option>English + Mandarin</option><option>Manglish</option><option>Multi-language</option></select></label>
              </div>
            </div>
            <section className="persona-advanced" id="persona-writing">
              <h2 className="persona-section-title"><Pencil size={20} />Writing samples</h2>
              <div className="persona-editor-detail"><label>Examples of your writing<textarea name="writingSamples" defaultValue={listValue(persona.writingSamples)} placeholder="Paste your writing here." /></label></div>
            </section>
            <section className="persona-advanced" id="persona-media" tabIndex={-1}>
              <h2 className="persona-section-title"><ImageIcon size={20} />Media references</h2>
              <div className="persona-editor-detail"><PersonaMediaLibrary assets={mediaAssets} onUploadingChange={setMediaUploading} onChange={assets => { setMediaAssets(assets); onEditingChange(true); }} /></div>
            </section>
            <section className="persona-advanced" id="persona-guardrails" tabIndex={-1}>
              <h2 className="persona-section-title"><SlidersHorizontal size={20} />Prompt guardrails</h2>
              <div className="persona-editor-detail grid two">
                <label>Approved topics<input name="approvedTopics" defaultValue={listValue(persona.approvedTopics)} placeholder="AI automation, founder productivity" /></label>
                <label>Off-limits topics<input name="offLimitsTopics" defaultValue={listValue(persona.offLimitsTopics)} placeholder="Politics, medical advice" /></label>
                <label>Natural phrases<input name="naturalPhrases" defaultValue={listValue(persona.naturalPhrases)} placeholder="Here's the thing, Real talk" /></label>
                <label>Banned vocabulary<input name="bannedVocabulary" defaultValue={listValue(persona.bannedVocabulary)} placeholder="synergy, disruptive" /></label>
                <label className="persona-opinions-field">Strong opinions<textarea name="strongOpinions" defaultValue={persona.strongOpinions} placeholder="AI will not replace jobs - it replaces tasks." /></label>
              </div>
            </section>
      </fieldset></form></div>
    </div>
  );
}

// Keep pending syncs across Research navigation; never share them between workspaces.
const researchScanSyncs = new Map<string, Promise<unknown>>();
function syncResearchScanOnce(workspaceId: string, id: string) {
  const key = `${workspaceId}:${id}`;
  let request = researchScanSyncs.get(key);
  if (!request) {
    request = post("syncResearchScan", { id }).catch(() => null).finally(() => researchScanSyncs.delete(key));
    researchScanSyncs.set(key, request);
  }
  return request;
}

function IntelligencePanel({ data, run, refresh, setDirectCreateInitial }: { data: AppData; run: (a: string, p?: Record<string, unknown>, m?: string) => Promise<any>; refresh: () => Promise<void>; setDirectCreateInitial: (initial: CreateContentInitial) => void }) {
  const [searchText, setSearchText] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const query = parseResearchQuery(searchText);
  const searchMode = query.mode;
  const [sortBy, setSortBy] = useState<"views" | "likes" | "date">("views");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [resultFilters, setResultFilters] = useState({ minViews: "", maxViews: "", minLikes: "", maxLikes: "" });
  const [searchMinViews, setSearchMinViews] = useState("0");
  const [activeScanId, setActiveScanId] = useState<string | null>(null);
  const [actorSource, setActorSource] = useState("all");
  const [contentType, setContentType] = useState("");
  const [uploadDate, setUploadDate] = useState("");
  const [pendingScan, setPendingScan] = useState<"url" | "keywords" | null>(null);
  const [startingScan, setStartingScan] = useState<AppData["researchScans"][number] | null>(null);
  const [scanError, setScanError] = useState("");
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  const submissionLock = useRef(false);
  const scrollPosition = useRef<number | null>(null);
  const contentArea = useRef<HTMLDivElement>(null);
  const lastOpenedScan = useRef<string | null>(null);
  const searchDock = useRef<HTMLElement>(null);
  const researchView = activeScanId ? "results" : "history";
  const [sourcePreview, setSourcePreview] = useState<SourceMediaPreview | null>(null);
  const activeScan = data.researchScans.find((scan) => scan.id === activeScanId);
  const availableContentTypes = useMemo(
    () => [
      researchContentTypes[0],
      ...(researchContentTypeByPlatform[actorSource] || []).map((id) => researchContentTypes.find((item) => item.id === id)).filter(Boolean) as typeof researchContentTypes[number][]
    ],
    [actorSource]
  );
  const activeScanStatus = activeScan?.status === "running" ? (activeScan.query ? "keywords" : "url") : null;
  const visibleResults = activeScan
    ? data.competitorResults.filter((item) => activeScan.resultIds.includes(item.id))
    : [];
  const filteredResults = visibleResults.filter(item =>
    (resultFilters.minViews === "" || item.views >= Number(resultFilters.minViews)) &&
    (resultFilters.maxViews === "" || item.views <= Number(resultFilters.maxViews)) &&
    (resultFilters.minLikes === "" || item.likes >= Number(resultFilters.minLikes)) &&
    (resultFilters.maxLikes === "" || item.likes <= Number(resultFilters.maxLikes))
  );
  const sortedResults = [...filteredResults].sort((a, b) => {
    const direction = sortDir === "desc" ? 1 : -1;
    if (sortBy === "likes") return (b.likes - a.likes) * direction;
    if (sortBy === "date") return (new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()) * direction;
    return (b.views - a.views) * direction;
  });
  const totalViews = sortedResults.reduce((sum, item) => sum + item.views, 0);
  const topResult = sortedResults[0];
  useEffect(() => {
    const syncLocation = () => {
      preserveScroll();
      setActiveScanId(new URLSearchParams(window.location.search).get("researchScan"));
    };
    syncLocation();
    window.addEventListener("popstate", syncLocation);
    return () => window.removeEventListener("popstate", syncLocation);
  }, []);
  useEffect(() => {
    const dock = searchDock.current;
    const main = dock?.closest<HTMLElement>(".page-motion");
    const header = main?.parentElement?.querySelector<HTMLElement>(".topbar");
    const globalHeader = header?.querySelector<HTMLElement>(".global-header");
    const sectionHeader = contentArea.current?.querySelector<HTMLElement>(".research-section-header");
    if (!dock || !main || !header) return;
    const measure = () => {
      main.style.setProperty("--research-global-height", `${globalHeader?.offsetHeight || 72}px`);
      main.style.setProperty("--research-dock-height", `${dock.offsetHeight}px`);
      main.style.setProperty("--research-section-height", `${sectionHeader?.offsetHeight || 0}px`);
      main.style.setProperty("--research-scroll-offset", `${dock.offsetHeight + (sectionHeader?.offsetHeight || 0) + 8}px`);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(dock); observer.observe(header); if (sectionHeader) observer.observe(sectionHeader); measure();
    return () => { observer.disconnect(); for (const property of ["--research-global-height", "--research-dock-height", "--research-section-height", "--research-scroll-offset"]) main.style.removeProperty(property); };
  }, [activeScanId]);
  useEffect(() => {
    const target = activeScanId ? document.getElementById("research-result-heading") : lastOpenedScan.current ? document.getElementById(`research-entry-${lastOpenedScan.current}`) : null;
    if (target) {
      const bounds = target.getBoundingClientRect();
      const sectionHeader = contentArea.current?.querySelector<HTMLElement>(".research-section-header");
      const headerBottom = Math.max(searchDock.current?.getBoundingClientRect().bottom || 0, sectionHeader?.contains(target) ? 0 : sectionHeader?.getBoundingClientRect().bottom || 0);
      const listBounds = target.closest(".research-search-list")?.getBoundingClientRect();
      const visible = bounds.top >= Math.max(headerBottom, listBounds?.top || 0) && bounds.bottom <= Math.min(window.innerHeight, listBounds?.bottom || window.innerHeight);
      (visible ? target : document.getElementById("research-query"))?.focus({ preventScroll: true });
    }
    if (activeScanId) {
      setResultFilters({ minViews: "", maxViews: "", minLikes: "", maxLikes: "" });
    }
  }, [activeScanId]);
  useLayoutEffect(() => {
    const content = contentArea.current;
    const main = content?.closest<HTMLElement>(".page-motion");
    const position = scrollPosition.current;
    if (content && main && position !== null) {
      content.style.minHeight = "";
      const shortage = position - (main.scrollHeight - main.clientHeight);
      if (shortage > 0) content.style.minHeight = `${content.offsetHeight + shortage}px`;
      main.scrollTop = position;
    }
    scrollPosition.current = null;
  }, [activeScanId, filtersOpen]);
  function preserveScroll() {
    const main = contentArea.current?.closest<HTMLElement>(".page-motion");
    if (main) scrollPosition.current = main.scrollTop;
  }
  useEffect(() => {
    if (contentType && !availableContentTypes.some((item) => item.id === contentType)) setContentType("");
  }, [actorSource, availableContentTypes, contentType]);
  const runningScanIds = JSON.stringify(data.researchScans.filter(scan => scan.status === "running").map(scan => scan.id).sort());
  useEffect(() => {
    const ids: string[] = JSON.parse(runningScanIds);
    if (!ids.length) return;
    let cancelled = false;
    let timer: number;
    const sync = async () => {
      await Promise.all(ids.map(id => syncResearchScanOnce(data.workspace.id, id)));
      if (cancelled) return;
      await refreshRef.current().catch(() => null);
      if (!cancelled) timer = window.setTimeout(sync, 7000);
    };
    void sync();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [runningScanIds, data.workspace.id]);
  const openScan = (id: string) => {
    preserveScroll();
    lastOpenedScan.current = id;
    const url = new URL(window.location.href);
    url.searchParams.set("researchScan", id);
    window.history.pushState({ ...window.history.state, researchEntry: true }, "", url);
    setActiveScanId(id);
    setResultFilters({ minViews: "", maxViews: "", minLikes: "", maxLikes: "" });
  };
  const showHistory = (replace = false) => {
    preserveScroll();
    if (!replace && window.history.state?.researchEntry) { window.history.back(); return; }
    const url = new URL(window.location.href);
    url.searchParams.delete("researchScan");
    window.history.replaceState({ ...window.history.state, researchEntry: false }, "", url);
    setActiveScanId(null);
  };
  const editSearch = () => {
    if (!activeScan) return;
    setSearchText(scanLabel(activeScan));
    setSearchMinViews(String(activeScan.minViews));
    setActorSource((activeScan.dimensions?.actorSources?.length || 0) > 1 ? "all" : activeScan.dimensions?.actorSources?.[0] || "all");
    setContentType(activeScan.dimensions?.contentType || activeScan.dimensions?.contentTypes?.[0] || "");
    setUploadDate(activeScan.dimensions?.uploadDate || "");
    searchDock.current?.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true });
  };
  const startScan = async (mode: "url" | "keywords", payload: Record<string, unknown>) => {
    if (submissionLock.current) return;
    submissionLock.current = true;
    const optimistic: AppData["researchScans"][number] = {
      id: "starting-search",
      url: mode === "url" ? String(payload.url) : `keyword:${payload.keywords}`,
      query: mode === "keywords" ? String(payload.keywords) : undefined,
      dimensions: mode === "keywords" ? payload.dimensions as AppData["researchScans"][number]["dimensions"] : undefined,
      platform: mode === "keywords" ? researchActors.find(actor => actor.id === actorSource)?.label || "Instagram" : query.platform || "Instagram",
      minViews: Number(payload.minViews || 0), resultIds: [], createdAt: new Date().toISOString(), status: "running", source: "apify"
    };
    flushSync(() => {
      setPendingScan(mode); setStartingScan(optimistic); setScanError("");
      lastOpenedScan.current = null; showHistory(true);
    });
    document.getElementById("research-query")?.focus({ preventScroll: true });
    try {
      const result = await run(mode === "url" ? "scanResearchUrl" : "scanKeywordResearch", payload, "Search saved in Recent searches. You can leave and come back later.");
      if (!result?.id) setScanError("We couldn’t start this search. Your search details are still above; try again.");
    } catch {
      setScanError("We couldn’t confirm this search. Refresh history before retrying to avoid starting it twice.");
    } finally {
      submissionLock.current = false;
      setPendingScan(null); setStartingScan(null);
    }
  };
  const submitSearch = () => {
    if (pendingScan) return;
    const minViews = Number(searchMinViews);
    if (query.error || !Number.isSafeInteger(minViews) || minViews < 0) {
      setScanError(query.error || "Minimum views must be a whole number of zero or more.");
      if (!query.error) { preserveScroll(); setFiltersOpen(true); }
      return;
    }
    void startScan(searchMode, searchMode === "url" ? { url: query.value, minViews } : {
      keywords: query.value, minViews,
      dimensions: { actorSources: actorSource === "all" ? researchActors.map(actor => actor.id) : [actorSource], contentType, contentTypes: contentType ? [contentType] : [], uploadDate }
    });
  };
  const generateContentFromResearch = (item: CompetitorResult) => {
    setDirectCreateInitial(createInitialFromResearchResult(item, data.promptTemplates));
  };
  const openSourcePreview = (item: CompetitorResult) => {
    setSourcePreview({
      title: item.title,
      platform: item.platform,
      sourceUrl: item.url,
      thumbnailUrl: item.thumbnailUrl,
      mediaUrl: item.mediaUrl,
      mediaType: item.mediaType,
      description: item.description
    });
  };
  const selectedActor = researchActors.find((item) => item.id === actorSource);
  const selectedContentType = availableContentTypes.find((item) => item.id === contentType);
  const historyScans = [...data.researchScans].sort((a,b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const scanLabel = (scanItem: AppData["researchScans"][number]) => scanItem.query || (scanItem.url.startsWith("keyword:") ? scanItem.url.split("|")[0].replace("keyword:", "") : scanItem.url);
  const filterCount = (searchMode === "keywords" ? Number(actorSource !== "all") + Number(Boolean(contentType)) + Number(Boolean(uploadDate)) : 0) + Number(Number(searchMinViews) > 0);
  const scopeSummary = searchMode === "url"
    ? `${query.platform || "Source URL"} · ${Number(searchMinViews) > 0 ? `${compact(Number(searchMinViews))}+ views` : "Any views"}`
    : `${selectedActor?.label || "All platforms"} · ${selectedContentType?.label || "All types"} · ${uploadDate ? uploadDate.replaceAll("-", " ") : "Any time"} · ${Number(searchMinViews) > 0 ? `${compact(Number(searchMinViews))}+ views` : "Any views"}`;
  const toggleFilters = () => { preserveScroll(); setFiltersOpen(open => !open); };
  const resetFilters = () => { setActorSource("all"); setContentType(""); setUploadDate(""); setSearchMinViews("0"); };
  const searchBar = <section ref={searchDock} className="research-search-dock research-unified-dock" aria-label="Search research">
    <form className="research-unified-form" noValidate onSubmit={event => { event.preventDefault(); submitSearch(); }} onKeyDown={event => {
      if (event.key === "Escape" && filtersOpen) { event.preventDefault(); preserveScroll(); setFiltersOpen(false); document.getElementById("research-filter-toggle")?.focus({ preventScroll: true }); }
    }}>
      <div className="research-query-row">
        <label className="research-query-field"><span className="sr-only">URL or keywords</span><Search size={18} aria-hidden="true" />
          <input id="research-query" name="query" type="search" value={searchText} onChange={event => { setSearchText(event.target.value); setScanError(""); }} placeholder="Search a URL or keywords" aria-describedby="research-scope-summary" autoComplete="off" />
        </label>
        <button id="research-filter-toggle" type="button" className={`research-filter-toggle ${filtersOpen ? "on" : ""}`} aria-label={filterCount ? `Filters, ${filterCount} active` : "Filters"} title="Filters" aria-controls="research-filter-panel" aria-expanded={filtersOpen} onClick={toggleFilters}>
          <SlidersHorizontal size={18} aria-hidden="true" /><span className="research-action-label">Filters</span>{filterCount > 0 && <span className="research-filter-count" aria-hidden="true">{filterCount}</span>}
        </button>
        <button className="primary research-submit" type="submit" disabled={!!pendingScan} aria-busy={!!pendingScan} aria-label={pendingScan ? "Searching..." : "Search"} title={pendingScan ? "Searching..." : "Search"}><Search size={18} aria-hidden="true" /><span className="research-action-label">{pendingScan ? "Searching..." : "Search"}</span></button>
      </div>
      <div className="research-scope-line"><p id="research-scope-summary" title={scopeSummary}>{scopeSummary}</p>{filterCount > 0 && <button type="button" className="research-reset" aria-label="Reset search filters" title="Reset search filters" onClick={resetFilters}><RotateCcw size={14} aria-hidden="true" /></button>}</div>
      <div id="research-filter-panel" className="research-filter-panel" hidden={!filtersOpen}>
        <div className="research-filter-grid">
          <label>Upload date<select value={uploadDate} onChange={event => setUploadDate(event.target.value)} disabled={searchMode === "url"}>
            <option value="">Any time</option><option value="today">Today</option><option value="this-week">This week</option><option value="this-month">This month</option><option value="this-year">This year</option>
          </select></label>
          <label>Platform<select value={searchMode === "url" ? "url" : actorSource} onChange={event => { setActorSource(event.target.value); setContentType(""); }} disabled={searchMode === "url"}>
            {searchMode === "url" && <option value="url">{query.platform || "From URL"}</option>}<option value="all">All platforms</option>{researchActors.map(actor => <option key={actor.id} value={actor.id}>{actor.label}</option>)}
          </select></label>
          <label>Content type<select value={contentType} onChange={event => setContentType(event.target.value)} disabled={searchMode === "url"}>
            {availableContentTypes.map(type => <option key={type.id} value={type.id}>{type.label}</option>)}
          </select></label>
          <label>Minimum views<input name="minViews" type="number" min="0" step="1" value={searchMinViews} onChange={event => setSearchMinViews(event.target.value)} /></label>
        </div>
        {searchMode === "url" && <p className="research-filter-hint">URL searches use the source in your link and minimum views. Upload date and content type apply to keywords.</p>}
      </div>
      {scanError && <p className="provider-error research-query-error" role="alert">{scanError}</p>}
    </form>
  </section>;
  return (
    <ResearchMotion viewKey={`${researchView}:${activeScanId || ""}`}>
      {sourcePreview && <SourceMediaPreviewPanel source={sourcePreview} onClose={() => setSourcePreview(null)} />}
      <CreatorPageHeader title="Research" art="research" />
      {searchBar}
      <div ref={contentArea} className="research-search-layout">
      {researchView === "history" && <section className="research-recent research-history research-search-history" aria-label="Recent searches">
        <div className="research-head research-section-header research-history-header"><h2 id="research-history-heading" tabIndex={-1}><Clock3 size={19} aria-hidden="true" />Recent searches</h2><button type="button" aria-label="Refresh history" title="Refresh history" onClick={() => void refresh()}><RefreshCcw size={16} aria-hidden="true" /><span>Refresh history</span></button></div>
        <p className="research-history-status" role="status">{pendingScan || historyScans.some(scan => scan.status === "running") ? "Searching in the background. You can leave and come back later." : `${historyScans.length} saved searches`}</p>
        <div id="research-history-list" className="research-recent-list research-search-list" role="region" aria-label="Saved searches">
          {startingScan && <ResearchSearchEntry scan={startingScan} label={scanLabel(startingScan)} onOpen={openScan} pending />}
          {historyScans.map(scan => <ResearchSearchEntry key={scan.id} scan={scan} label={scanLabel(scan)} onOpen={openScan} />)}
          {!historyScans.length && !startingScan && <p className="research-recent-empty">No recent searches yet.</p>}
        </div>
      </section>}
      {researchView === "results" && <section className="research-card saved-search-summary research-section-header">
        <div className="research-head"><div className="research-section-title"><span className="clbl">{activeScan ? activeScan.query ? "Keyword search" : "URL search" : "Saved search"}</span><h2 id="research-result-heading" tabIndex={-1} title={activeScan ? scanLabel(activeScan) : undefined}>{activeScan ? scanLabel(activeScan) : "Search unavailable"}</h2></div><div className="research-heading-actions">{activeScan && <button type="button" onClick={editSearch} disabled={activeScan.status === "running"}>Edit search</button>}<span id="research-back"><button type="button" onClick={() => showHistory()}><ArrowLeft size={16} aria-hidden="true" />Back to history</button></span></div></div>
      </section>}
      {researchView === "results" && activeScan && <div className="saved-search-details">
        <p>{new Date(activeScan.createdAt).toLocaleString()} · {(activeScan.dimensions?.actorSources?.length || 0) > 1 ? "All platforms" : activeScan.dimensions?.actorSources?.join(", ") || activeScan.platform}</p>
        <div className="saved-search-filters"><span>Minimum views: {compact(activeScan.minViews)}</span><span>Type: {activeScan.dimensions?.contentType || activeScan.dimensions?.contentTypes?.join(", ") || "All types"}</span><span>Upload date: {activeScan.dimensions?.uploadDate?.replaceAll("-", " ") || "Any time"}</span></div>
        {activeScan.status === "failed" && <p className="provider-error" role="alert">Search failed: {activeScan.error || "The provider could not complete this search. Edit the search to try again."}</p>}
        {activeScan.status !== "failed" && activeScan.error && <p className="provider-error">{activeScan.error}</p>}
        {activeScan.source === "fallback" && <p className="muted">Fallback results</p>}
      </div>}
      {researchView === "results" && activeScan && <div className="research-kpis">

        <Metric label="Tracked sources" value={data.competitors.length} />
        <Metric label="Qualified results" value={sortedResults.length} />
        <Metric label="Total views" value={compact(totalViews)} />
        <Metric label="Top post" value={topResult ? compact(topResult.views) : "-"} />
      </div>}

      {researchView === "results" && !activeScan && <section className="research-card"><p>This saved search is no longer available in your workspace. Return to history or start a new search above.</p></section>}
      {researchView === "results" && activeScan && <section className={`research-card results-card ${activeScanStatus ? "loading" : ""}`} aria-busy={activeScanStatus ? "true" : "false"}>
        <div className="research-head">
          <div>
            <h3>Qualified competitor results</h3>
            <p aria-live="polite">{sortedResults.length} of {visibleResults.length} saved results · Filters update instantly.</p>
          </div>
          <div className="research-sort">
            <label>Sort by<select aria-label="Sort by" value={sortBy} onChange={event => setSortBy(event.target.value as "views" | "likes" | "date")}><option value="views">Views</option><option value="likes">Likes</option><option value="date">Date</option></select></label>
            <button className="sort-direction" aria-label={sortDir === "desc" ? "Descending order. Switch to ascending" : "Ascending order. Switch to descending"} title={sortDir === "desc" ? "Highest first" : "Lowest first"} onClick={() => setSortDir(dir => dir === "desc" ? "asc" : "desc")}>{sortDir === "desc" ? <ArrowDown size={20} /> : <ArrowUp size={20} />}</button>
          </div>
        </div>
        <div className="result-filters" aria-label="Filter saved results">
          {([["minViews", "Minimum view count"], ["maxViews", "Maximum view count"], ["minLikes", "Minimum like count"], ["maxLikes", "Maximum like count"]] as const).map(([key,label]) => <label key={key}>{label}<input type="number" min="0" step="1" placeholder={key.startsWith("min") ? "0" : "No limit"} value={resultFilters[key]} onChange={event => setResultFilters(previous => ({...previous, [key]: event.target.value}))} /></label>)}
          <button disabled={!Object.values(resultFilters).some(Boolean)} onClick={() => setResultFilters({minViews: "", maxViews: "", minLikes: "", maxLikes: ""})}>Clear filters</button>
        </div>
        <div className="result-list">
          {activeScanStatus && (
            <div className="result-loading">
              <b>{activeScanStatus === "keywords" ? "Background keyword scan saved" : "Background URL scan saved"}</b>
              <p>Apify is collecting and filtering results now. You can switch tabs, leave Research, refresh, or come back later; this scan will stay in History until it finishes.</p>
              <div><span /></div>
            </div>
          )}
          <div className={activeScanStatus ? "stale-results" : "fresh-results"}>
          {sortedResults.map((item, index) => (
            <article className="result-row" key={item.id}>
              <div className="result-rank">{index + 1}</div>
              <button type="button" className="result-thumb" aria-label={"Preview " + item.title} onClick={() => openSourcePreview(item)}>{item.thumbnailUrl ? <img src={proxiedMediaUrl(item.thumbnailUrl)} alt="" /> : <span>{item.platform.slice(0, 2).toUpperCase()}</span>}</button>
              <div className="result-main">
                <span className="result-source"><PlatformIcon platform={item.platform}/>{item.platform}</span>
                <button className="result-title-button" type="button" onClick={() => openSourcePreview(item)}>{item.title}</button>
                <span>{new Date(item.publishedAt).toLocaleString()} · captured {new Date(item.capturedAt).toLocaleDateString()}</span>
                {item.description && <small>{item.description}</small>}
              </div>
              <div className="result-stat"><b>{compact(item.views)}</b><span>views</span></div>
              <div className="result-stat"><b>{compact(item.likes)}</b><span>likes</span></div>
              <div className="result-actions">
                <button type="button" onClick={() => openSourcePreview(item)}><Eye size={14} />Preview</button>
                <a href={item.url} target="_blank" rel="noreferrer"><ExternalLink size={14} />Open</a>
                <button className="plan-action generate-action" onClick={() => generateContentFromResearch(item)}><Wand2 size={14} />Generate Content</button>
              </div>
            </article>
          ))}
          </div>
          {sortedResults.length === 0 && !activeScanStatus && <div className="empty-state">{visibleResults.length ? "No results match these view and like counts. Adjust or clear the filters to see more." : activeScan?.status === "failed" ? "This search could not be completed. Edit the search to try again." : "This search has no saved results. Edit the search to broaden its filters."}</div>}
        </div>
      </section>}

      </div>
    </ResearchMotion>
  );
}

function ResearchSearchEntry({ scan, label, onOpen, pending = false }: { scan: AppData["researchScans"][number]; label: string; onOpen: (id: string) => void; pending?: boolean }) {
  return <button type="button" id={`research-entry-${scan.id}`} disabled={pending} className="research-search-entry research-history-entry" onClick={() => onOpen(scan.id)}>
    {(scan.dimensions?.actorSources?.length || 0) > 1 ? <Globe size={24} aria-label="All platforms" /> : <PlatformIcon platform={scan.dimensions?.actorSources?.[0] || scan.platform} />}
    <span className="research-search-entry-main"><b title={label}>{label}</b><span className="research-search-entry-meta"><span>{scan.resultIds.length} saved results · Minimum {compact(scan.minViews)} views</span><time dateTime={scan.createdAt}>{new Date(scan.createdAt).toLocaleString()}</time><span className={`history-entry-status ${scan.status || "done"}`}>{scan.status === "running" ? "Searching" : scan.status === "failed" ? "Failed" : "Completed"}</span></span></span>
    <ArrowRight size={16} aria-hidden="true" />
  </button>;
}

function planContentKind(format: string): "video" | "image" | "text" {
  const lower = format.toLowerCase();
  if (lower.includes("video") || lower.includes("short") || lower.includes("reel") || lower.includes("tiktok") || lower.includes("youtube")) return "video";
  if (lower.includes("image") || lower.includes("carousel")) return "image";
  return "text";
}

function defaultPlanDuration(format: string) {
  const lower = format.toLowerCase();
  if (lower.includes("long")) return 60;
  return lower.includes("video") || lower.includes("short") || lower.includes("reel") ? 8 : "";
}

const contentFormatOptions = [
  "Short video 9:16",
  "Long-form video 16:9",
  "Image 1:1",
  "Image 4:5",
  "Image 16:9",
  "Image 9:16",
  "Text post",
  "Long-form article"
];

type AssetReference = { role: "product photo" | "avatar/persona" | "logo" | "audio"; fileName: string; previewUrl: string; file: File };
type GenerationAssetReference = Pick<AssetReference, "role" | "fileName"> & { url?: string; storageKey?: string; contentType?: string };
type ReferenceRole = AssetReference["role"];

function personaAssetToReference(asset: PersonaMediaAsset): GenerationAssetReference {
  return {
    role: asset.role,
    fileName: asset.label || asset.fileName,
    url: asset.url,
    storageKey: asset.storageKey,
    contentType: asset.contentType
  };
}

function referenceLabelForRole(role: ReferenceRole) {
  if (role === "product photo") return "Product photo";
  if (role === "avatar/persona") return "Avatar";
  if (role === "logo") return "Logo";
  return "Audio";
}

function createContentInitialFromDraft(draft: PlanDraft): CreateContentInitial {
  const format = draft.format && contentFormatOptions.includes(draft.format) ? draft.format : "Short video 9:16";
  const kind = planContentKind(format);
  return {
    sourceLabel: "AI generated draft",
    sourceTitle: draft.topic || "AI generated content",
    sourceDescription: draft.description || "Generated from your Create Content instruction. Review and adjust before generating.",
    kind,
    duration: kind === "video" ? draft.duration || defaultPlanDuration(format) || 8 : undefined,
    aspectRatio: defaultAspectRatioForFormat(format),
    prompt: draft.videoPrompt || draft.description || draft.topic || "",
    caption: draft.caption || "",
    hashtags: draft.hashtags || "",
    platform: defaultPlatformForKind(kind)
  };
}

function preferredFormatForKind(kind: GenerationKind, aspectRatio?: string) {
  if (kind === "image") {
    const ratio = aspectRatio === "1:1" || aspectRatio === "4:5" || aspectRatio === "16:9" || aspectRatio === "9:16" ? aspectRatio : "4:5";
    return `Image ${ratio}`;
  }
  if (kind === "text") return "Text post";
  return aspectRatio === "16:9" ? "Long-form video 16:9" : "Short video 9:16";
}

function durationOptionsForModel(model: string) {
  if (model === "veo-fast") return [8];
  if (model === "seedance-2.0") return Array.from({ length: 12 }, (_, index) => index + 4);
  return [];
}

const automationModelOptions = {
  video: [
    { value: "veo-fast", label: "VEO Fast" },
    { value: "seedance-2.0", label: "Seedance 2.0" }
  ],
  image: [
    { value: "gpt-image-2", label: "GPT Image 2" },
    { value: "nanobanana-pro", label: "Nanobanana Pro" }
  ],
  text: [
    { value: "gemini-3.5-flash", label: "Gemini 3.5 Flash" }
  ],
  auto: [
    { value: "auto", label: "Auto by selected source" },
    { value: "veo-fast", label: "VEO Fast for video" },
    { value: "gpt-image-2", label: "GPT Image 2 for image" },
    { value: "gemini-3.5-flash", label: "Gemini 3.5 Flash for text" }
  ]
} as const;

function automationKindFromContentType(contentType: string): "video" | "image" | "text" | "auto" {
  if (contentType === "short-video" || contentType === "long-video" || contentType === "video") return "video";
  if (contentType === "text") return "text";
  if (contentType === "auto") return "auto";
  return "image";
}

function automationDefaultModel(contentType: string) {
  const kind = automationKindFromContentType(contentType);
  return automationModelOptions[kind][0].value;
}

function automationDimensionOptions(contentType: string, selectedPlatforms: Platform[] = []) {
  const kind = automationKindFromContentType(contentType);
  const has = (platform: Platform) => selectedPlatforms.includes(platform);
  if (kind === "text") return [] as { value: string; label: string }[];
  if (contentType === "long-video") return [{ value: "16:9", label: "16:9 landscape - YouTube / long video" }];
  if (contentType === "short-video" || contentType === "video") return [{ value: "9:16", label: "9:16 vertical - Reels / TikTok / Shorts" }, { value: "16:9", label: "16:9 landscape - YouTube / Facebook video" }];
  if (kind === "auto") return [{ value: "9:16", label: "9:16 vertical default" }, { value: "16:9", label: "16:9 landscape fallback" }];
  const options = [
    { value: "4:5", label: "4:5 portrait - Instagram / Facebook feed" },
    { value: "1:1", label: "1:1 square - Instagram / Facebook" },
    { value: "9:16", label: "9:16 story/reel cover" },
    { value: "16:9", label: "16:9 landscape - LinkedIn / website / YouTube community" }
  ];
  if (selectedPlatforms.length === 0) return options;
  if (has("LinkedIn") && !has("Instagram") && !has("TikTok")) return [options[3], options[0], options[1]];
  if (has("Instagram") || has("Facebook")) return options;
  return options;
}

function automationDefaultAspectRatio(contentType: string, selectedPlatforms: Platform[] = []) {
  return automationDimensionOptions(contentType, selectedPlatforms)[0]?.value || "1:1";
}

function closestDuration(value: number | string | undefined, options: number[]) {
  if (options.length === 0) return "";
  const numeric = Number(value || options[0]);
  return String(options.reduce((best, option) => Math.abs(option - numeric) < Math.abs(best - numeric) ? option : best, options[0]));
}

function defaultAspectRatioForFormat(format?: string) {
  if (format?.includes("1:1")) return "1:1";
  if (format?.includes("4:5")) return "4:5";
  if (format?.includes("16:9")) return "16:9";
  return "9:16";
}

function defaultGenerationPrompt(brief: Brief, kind = planContentKind(brief.format)) {
  const existing = brief.videoPrompt || [brief.description, brief.outline?.join(". "), brief.creativeNotes].filter(Boolean).join("\n");
  if (existing.trim()) return existing;
  if (kind === "image") {
    return `Create a polished social carousel or image post about "${brief.topic}". Use clean SME business visuals, strong headline hierarchy, practical examples, brand-safe composition, and a clear final takeaway.`;
  }
  if (kind === "text") {
    return `Write a founder-led social post about "${brief.topic}". Make it practical, specific, concise, and useful for SME owners. Start with a strong hook, explain the insight, give an example, and close with a clear takeaway.`;
  }
  return `Create a ${brief.format || "short-form video"} about "${brief.topic}". Use a direct opening hook, practical SME automation example, clean office or screen-recording visuals, concise text overlays, natural pacing, and a clear CTA.`;
}

function defaultCaption(brief: Brief) {
  if (brief.caption?.trim()) return brief.caption;
  return `${brief.topic}. A practical reminder for SME teams: automate the repeatable work first, then scale the parts that need human judgment.`;
}

function defaultHashtags(brief: Brief) {
  if (brief.hashtags?.length) return brief.hashtags.join(", ");
  const formatTag = planContentKind(brief.format) === "video" ? "#VideoContent" : planContentKind(brief.format) === "image" ? "#Carousel" : "#ContentStrategy";
  return ["#SME", "#Automation", "#AI", formatTag].join(", ");
}

function defaultPlatformForKind(kind: GenerationKind): Platform {
  if (kind === "text") return "LinkedIn";
  if (kind === "image") return "Instagram";
  return "TikTok";
}

async function uploadAssetReferences(refs: AssetReference[]): Promise<GenerationAssetReference[]> {
  const uploaded: GenerationAssetReference[] = [];
  for (const ref of refs) {
    const form = new FormData();
    form.set("role", ref.role);
    form.set("file", ref.file);
    const res = await fetch("/api/uploads", { method: "POST", body: form });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || `Upload failed for ${ref.fileName}`);
    uploaded.push({
      role: ref.role,
      fileName: ref.fileName,
      url: String(json.url || ""),
      storageKey: String(json.storageKey || ""),
      contentType: String(json.contentType || ref.file.type || "")
    });
  }
  return uploaded;
}

function placementsForKind(kind: GenerationKind) {
  if (kind === "video") return ["TikTok", "FB/IG Reels", "YouTube Shorts"];
  if (kind === "image") return ["Instagram", "LinkedIn", "Facebook"];
  return ["LinkedIn", "X", "Threads"];
}

function referenceLabel(ref: GenerationAssetReference) {
  return `"${ref.fileName}"${ref.url ? ` at ${ref.url}` : ""}`;
}

function enrichPromptForSocialConversion(basePrompt: string, kind: GenerationKind, refs: GenerationAssetReference[]) {
  const mediaLabel = kind === "image" ? "image" : kind === "video" ? "video" : "post";
  const conversionDirection = `Optimize this ${mediaLabel} for high-conversion, high-quality social media publishing: use a strong opening hook, platform-native pacing or layout, clear visual hierarchy, specific benefit language, and a direct CTA.`;
  if (kind === "text" || refs.length === 0) return [basePrompt, conversionDirection].filter(Boolean).join("\n\n");
  const productRef = refs.find((ref) => ref.role === "product photo");
  const avatarRef = refs.find((ref) => ref.role === "avatar/persona");
  const logoRef = refs.find((ref) => ref.role === "logo");
  const audioRef = refs.find((ref) => ref.role === "audio");
  const lines = [
    productRef ? `- Product photo reference ${referenceLabel(productRef)}: include the product/photo visibly as a main visual element. Preserve its important details and integrate it naturally into the scene/composition.` : "",
    avatarRef ? `- Avatar/persona reference ${referenceLabel(avatarRef)}: use this as the on-screen person/creator/persona reference. Keep the face/persona recognizable and consistent with the uploaded reference.` : "",
    logoRef ? `- Logo reference ${referenceLabel(logoRef)}: include this exact brand logo clearly in the ${mediaLabel}, preferably in a clean corner, product lockup, end frame, or brand-safe area. Do not replace it with generic text or an invented logo.` : "",
    audioRef && kind === "video" ? `- Audio reference ${referenceLabel(audioRef)}: use this only as the user-approved audio direction. Replace the source video's original audio with a new safe audio/voice style based on this reference when the provider supports it; otherwise describe the intended audio clearly in the video prompt.` : ""
  ].filter(Boolean);
  const visualDirection = [
    `Required uploaded reference usage for this ${mediaLabel}:`,
    ...lines,
    `All selected uploaded elements must appear in the final ${mediaLabel} unless physically impossible. Compose them so they look intentional, premium, and native to social media rather than pasted on.`,
    `Add appropriate stroke, outline, drop shadow, backing shape, spacing, or contrast treatment so the logo and uploaded photo/persona remain clearly distinguishable from the background.`,
    kind === "video"
      ? "For video, keep the logo visible for the opening or ending brand frame and include the product/persona reference in the main scene or B-roll. Maintain visual consistency across shots."
      : "For image, make the logo and product/persona references readable at mobile feed size. Use a clean layout with enough negative space and avoid covering the logo with text."
  ].join("\n");
  return [basePrompt, visualDirection, conversionDirection].filter(Boolean).join("\n\n");
}

function PlanEditorForm({ brief, draft, onSubmit, onCancel, submitLabel }: { brief?: Brief; draft?: PlanDraft; onSubmit: (form: FormData) => Promise<void>; onCancel: () => void; submitLabel: string }) {
  const source = brief || draft;
  const [format, setFormat] = useState(source?.format && contentFormatOptions.includes(source.format) ? source.format : "Short video 9:16");
  useEffect(() => {
    setFormat(source?.format && contentFormatOptions.includes(source.format) ? source.format : "Short video 9:16");
  }, [source?.format]);
  return (
    <form action={onSubmit} className="plan-edit">
      {brief && (
        <div className="plan-edit-head">
          <div>
            <div className="clbl">Editing content plan</div>
            <p>Review or change the fields used to create the final asset.</p>
          </div>
          <button type="button" onClick={onCancel}><ArrowLeft size={14} />Back to plans</button>
        </div>
      )}
      {brief && <input type="hidden" name="id" value={brief.id} />}
      <label>Topic<input name="topic" defaultValue={source?.topic || ""} required /></label>
      <label>Format<select name="format" value={format} onChange={(event) => setFormat(event.target.value)}>{contentFormatOptions.map((option) => <option key={option}>{option}</option>)}</select></label>
      <label>Description<textarea name="description" defaultValue={source?.description || ""} /></label>
      <label>Video prompt<textarea name="videoPrompt" defaultValue={source?.videoPrompt || ""} /></label>
      {planContentKind(format) === "video" && <label>Duration (seconds)<input name="duration" type="number" min="1" step="1" defaultValue={source?.duration || defaultPlanDuration(format)} /></label>}
      <label>Hooks<textarea name="hooks" defaultValue={brief ? (brief.hooks || []).join("\n") : draft?.hooks || ""} /></label>
      <label>Outline<textarea name="outline" defaultValue={brief ? (brief.outline || []).join("\n") : draft?.outline || ""} /></label>
      <label>Shot list<textarea name="shotList" defaultValue={brief ? (brief.shotList || []).join("\n") : draft?.shotList || ""} /></label>
      <label>Creative notes<textarea name="creativeNotes" defaultValue={source?.creativeNotes || ""} /></label>
      <label>Caption<textarea name="caption" defaultValue={source?.caption || ""} /></label>
      <label>Hashtags<input name="hashtags" defaultValue={brief ? (brief.hashtags || []).join(", ") : draft?.hashtags || ""} /></label>
      <div className="grid two">
        <label>Optimal time<input name="optimalTime" defaultValue={source?.optimalTime || ""} /></label>
        <label>Expected performance<input name="expectedPerformance" defaultValue={source?.expectedPerformance || ""} /></label>
      </div>
      <div className="row-actions">
        <button className="primary" type="submit"><Check size={14} />{submitLabel}</button>
        <button type="button" onClick={onCancel}>{brief ? "Back to plans" : "Cancel"}</button>
      </div>
    </form>
  );
}

function BriefPanel({ data, run, setScreen, pendingPlan, setPendingGeneration }: { data: AppData; run: (a: string, p?: Record<string, unknown>, m?: string) => Promise<any>; setScreen: (screen: string) => void; pendingPlan: PendingPlan | null; setPendingGeneration: (generation: PendingGeneration | null) => void }) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [generatingBrief, setGeneratingBrief] = useState<Brief | null>(null);
  const [creatingPlan, setCreatingPlan] = useState(false);
  const [aiPromptOpen, setAiPromptOpen] = useState(false);
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiError, setAiError] = useState("");
  const [aiDraft, setAiDraft] = useState<PlanDraft | null>(null);
  const [sourcePreview, setSourcePreview] = useState<SourceMediaPreview | null>(null);
  const [previewAsset, setPreviewAsset] = useState<Asset | null>(null);
  const planTime = (value?: string) => {
    const time = value ? new Date(value).getTime() : 0;
    return Number.isFinite(time) ? time : 0;
  };
  const plans = [...data.briefs].sort((a, b) => planTime(b.createdAt) - planTime(a.createdAt));
  const save = async (form: FormData) => {
    await run("updateBrief", Object.fromEntries(form.entries()), "Content plan updated");
    setEditingId(null);
  };
  const create = async (form: FormData) => {
    await run("createBrief", Object.fromEntries(form.entries()), "Content plan created");
    setCreatingPlan(false);
    setAiDraft(null);
  };
  const closeCreate = () => {
    setCreatingPlan(false);
    setAiPromptOpen(false);
    setAiError("");
    setAiDraft(null);
  };
  const generateAiDraft = async (form: FormData) => {
    const idea = String(form.get("idea") || "").trim();
    if (!idea) {
      setAiError("Tell me what you want to create first.");
      return;
    }
    setAiError("");
    setAiGenerating(true);
    try {
      const draft = await post("generateBriefWithAi", { idea }) as PlanDraft;
      setAiDraft(draft);
      setAiPromptOpen(false);
    } catch (error) {
      setAiError(error instanceof Error ? error.message : "AI generation failed.");
    } finally {
      setAiGenerating(false);
    }
  };
  const generate = (brief: Brief) => setGeneratingBrief(brief);
  const sourceFromBrief = (brief: Brief): SourceMediaPreview | null => {
    if (!brief.sourceUrl && !brief.sourceThumbnailUrl && !brief.sourceMediaUrl) return null;
    return {
      title: brief.sourceTitle || brief.topic,
      platform: brief.sourcePlatform || brief.platforms[0],
      sourceUrl: brief.sourceUrl,
      thumbnailUrl: brief.sourceThumbnailUrl,
      mediaUrl: brief.sourceMediaUrl,
      mediaType: brief.sourceMediaType,
      description: brief.description
    };
  };
  const latestAssetForBrief = (brief: Brief) => [...data.assets]
    .filter((asset) => asset.briefId === brief.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];
  return (
    <div className="plan-page">
      {sourcePreview && <SourceMediaPreviewPanel source={sourcePreview} onClose={() => setSourcePreview(null)} />}
      {previewAsset?.assetUrl && <AssetPreviewPanel asset={previewAsset} onClose={() => setPreviewAsset(null)} />}
      {creatingPlan && (
        <div className="modal-backdrop">
          <div className="generation-modal">
            <div className="modal-head">
              <div>
                <h3>New content plan</h3>
                <p>Optional manual entry. Most plans can also be created from Research or filled with AI first.</p>
              </div>
              <div className="row-actions">
                <button className="primary" onClick={() => setAiPromptOpen(true)}><Sparkles size={14} />Fill fields with AI</button>
                <button onClick={closeCreate}>Close</button>
              </div>
            </div>
            {aiPromptOpen && (
              <div className="ai-plan-box">
                <form onSubmit={(event) => { event.preventDefault(); void generateAiDraft(new FormData(event.currentTarget)); }}>
                  <label>Tell me in a sentence or few, then I can create anything for you.
                    <textarea name="idea" placeholder="Example: Create an Instagram image post about why SME owners should automate invoice follow-ups." autoFocus />
                  </label>
                  {aiError && <div role="alert" className="provider-error">{aiError}</div>}
                  <div className="row-actions">
                    <button className="primary" type="submit" disabled={aiGenerating}><Sparkles size={14} />{aiGenerating ? <AnimatedDots label="Generating" /> : "Fill fields"}</button>
                    <button type="button" onClick={() => setAiPromptOpen(false)} disabled={aiGenerating}>Cancel</button>
                  </div>
                </form>
              </div>
            )}
            <PlanEditorForm key={aiDraft ? JSON.stringify(aiDraft) : "blank"} draft={aiDraft || undefined} onSubmit={create} onCancel={closeCreate} submitLabel="Create plan" />
          </div>
        </div>
      )}
      {generatingBrief && (
        <GenerationModal
          brief={generatingBrief}
          personaAssets={data.personaProfile.mediaAssets || []}
          onClose={() => setGeneratingBrief(null)}
          onStart={(generation) => {
            flushSync(() => {
              setPendingGeneration(generation);
              setGeneratingBrief(null);
              setScreen("publish");
            });
          }}
          onSubmit={async (payload) => {
            await run("generateDraftFromPlan", payload, "Generation queued in Publish");
            setPendingGeneration(null);
          }}
        />
      )}
      <section className="plan-hero">
        <div>
          <div className="clbl">Content Plan</div>
          <h2>Review and refine generated plans</h2>
          <p>Plans are editable briefs. Review the prompt, caption, hashtags, format, and notes, then create the final asset in Publish.</p>
        </div>
        <div className="plan-hero-actions">
          <div className="plan-count-pill">
            <strong>{plans.length}</strong>
            <span>Total saved plans</span>
          </div>
          <button onClick={() => setCreatingPlan(true)}><Plus size={14} />Manual plan</button>
        </div>
      </section>
      <div className="plan-list">
        {pendingPlan && (
          <article className="plan-card pending-plan">
            <div className="plan-index"><span /></div>
            <div className="plan-summary">
              <h3><AnimatedDots label="Generating content plan" /></h3>
              <p>{pendingPlan.title}</p>
              <small>{pendingPlan.description}</small>
              <div className="mini-progress"><span /></div>
            </div>
            <span className="status generating"><AnimatedDots label="Generating" /></span>
          </article>
        )}
        {plans.map((brief, index) => (
          <article className="plan-card" key={brief.id}>
            {editingId === brief.id ? (
              <PlanEditorForm brief={brief} onSubmit={save} onCancel={() => setEditingId(null)} submitLabel="Save" />
            ) : (
              <>
                {(() => {
                  const source = sourceFromBrief(brief);
                  const latestAsset = latestAssetForBrief(brief);
                  const hasGeneratedDraft = Boolean(latestAsset);
                  const canPreviewOutput = Boolean(latestAsset?.assetUrl);
                  return (
                <div className="plan-card-head compact">
                  <div className="plan-number">{index + 1}</div>
                  <div className="plan-summary-text">
                    <h3>{brief.topic}</h3>
                    <p>{brief.description || brief.hooks[0]}</p>
                  </div>
                  <div className="plan-type">{brief.format}</div>
                  <div className="plan-date">{brief.createdAt ? new Date(brief.createdAt).toLocaleString() : "No timestamp"}</div>
                  <div className="row-actions">
                    {source && <button type="button" onClick={() => setSourcePreview(source)}><Eye size={14} />Source</button>}
                    {canPreviewOutput && latestAsset && <button type="button" onClick={() => setPreviewAsset(latestAsset)}><Film size={14} />View output</button>}
                    {hasGeneratedDraft && !canPreviewOutput && <button type="button" onClick={() => setScreen("publish")}><RefreshCcw size={14} />In Publish</button>}
                    <button onClick={() => setEditingId(brief.id)}>Edit</button>
                    <button onClick={() => run("deleteBrief", { id: brief.id }, "Content plan deleted")}>Delete</button>
                    <button className="primary plan-create-button" onClick={() => generate(brief)}><Wand2 size={14} />{hasGeneratedDraft ? "Create again" : "Create asset"}</button>
                  </div>
                </div>
                  );
                })()}
              </>
            )}
          </article>
        ))}
        {plans.length === 0 && <div className="empty-state">No content plans yet. Create one from Research results, or use Manual plan when you already know the brief.</div>}
      </div>
    </div>
  );
}

function CreateContentModule({ initial, draftKey, persona, personaAssets = [], onSubmit, onCancel, onUsePlan, onStart, requiresPromptReview = false, submitLabel = "Generate", busyLabel = "Sending to Publish" }: { initial: CreateContentInitial; draftKey?: string; persona?: PersonaProfile; personaAssets?: PersonaMediaAsset[]; onSubmit: (payload: Record<string, unknown>) => Promise<void>; onCancel?: () => void; onUsePlan?: () => void; onStart?: (generation: PendingGeneration) => void; requiresPromptReview?: boolean; submitLabel?: string; busyLabel?: string }) {
  const initialKey = JSON.stringify([initial.sourceLabel, initial.sourceTitle, initial.sourceDescription, initial.prompt, initial.caption, initial.hashtags, initial.kind, initial.model, initial.duration, initial.aspectRatio, initial.platform]);
  const appliedInitialKey = useRef(initialKey);
  const [activeInitial, setActiveInitial] = useState<CreateContentInitial>(initial);
  const [formVersion, setFormVersion] = useState(0);
  const [kind, setKind] = useState<GenerationKind>(initial.kind);
  const [preferredModel, setModel] = useState<string>(initial.model || (initial.kind === "video" ? "seedance-2.0" : ""));
  const [promptInput, setPromptInput] = useState(initial.prompt);
  const [draftReady, setDraftReady] = useState(!draftKey);
  const [draftError, setDraftError] = useState("");
  const [catalog, setCatalog] = useState<CreateModelCatalog | null>(null);
  const [modelsLoading, setModelsLoading] = useState(true);
  const [catalogError, setCatalogError] = useState("");
  const [preferredCopyModel, setCopyModel] = useState("");
  const modelOptions = catalog?.models[kind] || [];
  const model = modelOptions.find(item => item.id === preferredModel)?.id || (kind === "video" ? modelOptions.find(item => item.id === "seedance-2.0")?.id : undefined) || modelOptions[0]?.id || "";
  const writingOptions = catalog?.models.text || [];
  const copyModel = kind === "text" ? model : writingOptions.find(item => item.id === preferredCopyModel)?.id || writingOptions[0]?.id || "";
  useEffect(() => {
    const controller = new AbortController();
    setModelsLoading(true); setCatalogError("");
    void fetch("/api/account/create-models", { cache: "no-store", signal: controller.signal }).then(async response => {
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not check models. Reload the page to try again.");
      if (!controller.signal.aborted) setCatalog(result);
    }).catch(error => {
      if (!controller.signal.aborted) { setCatalog(null); setCatalogError(error instanceof Error ? error.message : "Could not check models. Reload the page to try again."); }
    }).finally(() => { if (!controller.signal.aborted) setModelsLoading(false); });
    return () => controller.abort();
  }, []);
  const [duration, setDuration] = useState(closestDuration(initial.duration || 8, durationOptionsForModel(initial.model || "")));
  const [platform, setPlatform] = useState<Platform>(initial.platform || defaultPlatformForKind(initial.kind));
  const [usePersona, setUsePersona] = useState(true);
  const [aspectRatio, setAspectRatio] = useState(initial.aspectRatio || (initial.kind === "image" ? "4:5" : "9:16"));
  const [tone, setTone] = useState("Practical founder-led");
  const [length, setLength] = useState("Medium");
  const [variants, setVariants] = useState("1");
  const [submitError, setSubmitError] = useState("");
  const submitBusy = useRef(false);
  const [busy, setBusy] = useState(false);
  const [captionMode, setCaptionMode] = useState<"generated" | "user">("generated");
  const [hashtagsMode, setHashtagsMode] = useState<"generated" | "user">("generated");
  const [captionInput, setCaptionInput] = useState("");
  const [hashtagsInput, setHashtagsInput] = useState("");
  const needsCopy = captionMode === "generated" || hashtagsMode === "generated" || !captionInput.trim() || !hashtagsInput.trim();
  const needsWriting = needsCopy || (requiresPromptReview && kind === "video");
  const modelError = catalogError || (kind !== "text" ? catalog?.errors[kind] : needsCopy ? catalog?.errors.text : "") || (needsWriting ? catalog?.errors.text : "") || "";
  const modelsReady = (kind === "text" && !needsCopy) || (!modelsLoading && Boolean(model) && (!needsWriting || Boolean(copyModel)));
  const [selectedPersonaAssetIds, setSelectedPersonaAssetIds] = useState<string[]>(() => personaAssets.map(asset => asset.id));
  const visualAssetsEnabled = kind === "video" || kind === "image";
  useEffect(() => {
    if (!draftKey) return;
    const saved = readCreateContentDraft(draftKey);
    if (saved) {
      setKind(saved.kind); setPromptInput(saved.prompt); setModel(saved.preferredModel); setCopyModel(saved.preferredCopyModel);
      setDuration(saved.duration); setPlatform(saved.platform as Platform); setUsePersona(saved.usePersona);
      setAspectRatio(saved.aspectRatio); setTone(saved.tone); setLength(saved.length); setVariants(saved.variants);
      setCaptionMode(saved.captionMode); setHashtagsMode(saved.hashtagsMode); setCaptionInput(saved.captionInput); setHashtagsInput(saved.hashtagsInput);
      setSelectedPersonaAssetIds(saved.selectedPersonaAssetIds);
    }
    setDraftReady(true);
  }, [draftKey]);
  useEffect(() => {
    if (!draftKey || !draftReady) return;
    const saved = writeCreateContentDraft(draftKey, { version: 1, kind, prompt: promptInput, preferredModel, preferredCopyModel, duration: String(duration), platform, usePersona, aspectRatio, tone, length, variants, captionMode, hashtagsMode, captionInput, hashtagsInput, selectedPersonaAssetIds });
    setDraftError(saved ? "" : "This browser could not save your draft. Keep this page open to retain your inputs.");
  }, [draftKey, draftReady, kind, promptInput, preferredModel, preferredCopyModel, duration, platform, usePersona, aspectRatio, tone, length, variants, captionMode, hashtagsMode, captionInput, hashtagsInput, selectedPersonaAssetIds]);
  const resetFormFromInitial = (next: CreateContentInitial) => {
    const nextModel = next.model || "";
    setActiveInitial(next);
    setPromptInput(next.prompt);
    setCaptionMode("generated"); setHashtagsMode("generated"); setCaptionInput(""); setHashtagsInput("");
    setKind(next.kind);
    setModel(nextModel);
    setAspectRatio(next.aspectRatio || (next.kind === "image" ? "4:5" : "9:16"));
    setPlatform(next.platform || defaultPlatformForKind(next.kind));
    setDuration(closestDuration(next.duration || 8, durationOptionsForModel(nextModel)));
    setFormVersion((value) => value + 1);
  };
  useEffect(() => {
    // The state already contains the initial values. Preserve edits through mount
    // effects and background refreshes that recreate an equivalent source object.
    if (draftKey || appliedInitialKey.current === initialKey) return;
    appliedInitialKey.current = initialKey;
    resetFormFromInitial(initial);
  }, [initial, initialKey, draftKey]);
  const changeKind = (next: GenerationKind) => {
    const nextModel = (next === "video" ? catalog?.models.video.find(item => item.id === "seedance-2.0")?.id : undefined) || catalog?.models[next][0]?.id || "";
    setKind(next);
    setAspectRatio(next === "image" ? "4:5" : "9:16");
    setModel(nextModel);
    setPlatform(defaultPlatformForKind(next));
    setDuration(closestDuration(activeInitial.duration || 8, durationOptionsForModel(nextModel)));
  };
  const changeModel = (next: string) => {
    setModel(next);
    setDuration(closestDuration(activeInitial.duration || duration || 8, durationOptionsForModel(next)));
  };
  useEffect(() => {
    if (model) setDuration(current => closestDuration(current, durationOptionsForModel(model)));
  }, [model]);
  const submit = async (form: FormData) => {
    if (submitBusy.current) return;
    if (!modelsReady) { setSubmitError(modelError || "Wait for available models, or reload the page to try again."); return; }
    submitBusy.current = true;
    setSubmitError("");
    setBusy(true);
    try {
      const selectedPlatform = String(form.get("platform") || platform || defaultPlatformForKind(kind));
      onStart?.({
        title: activeInitial.sourceTitle,
        description: visualAssetsEnabled && (usePersona && selectedPersonaAssetIds.length) ? "Preparing selected references and provider generation." : "Preparing provider generation.",
        kind,
        model,
        startedAt: Date.now()
      });
      const personaRefs = personaAssets.filter((asset) => usePersona && selectedPersonaAssetIds.includes(asset.id) && (kind === "video" || asset.role !== "audio")).map(personaAssetToReference);
      const cleanRefs = visualAssetsEnabled ? personaRefs : [];
      const promptWithDuration = withSelectedVideoDuration(String(form.get("prompt") || ""), kind, duration);
      const prompt = enrichPromptForSocialConversion(promptWithDuration, kind, cleanRefs);
      await onSubmit({
        platform: selectedPlatform,
        usePersona,
        prompt,
        caption: captionMode === "user" ? captionInput : "",
        captionMode,
        hashtags: hashtagsMode === "user" ? hashtagsInput : "",
        hashtagsMode,
        publishingCopyModel: copyModel,
        aspectRatio: String(form.get("aspectRatio") || ""),
        variants: String(form.get("variants") || ""),
        tone: String(form.get("tone") || ""),
        length: String(form.get("length") || ""),
        assetReferences: cleanRefs,
        generationType: kind,
        generationModel: kind === "text" && !needsCopy ? "user-input" : model,
        duration: kind === "video" ? duration : undefined
      });
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : "Could not queue content. Your edits are still here.");
    } finally {
      submitBusy.current = false;
      setBusy(false);
    }
  };
  const durationOptions = durationOptionsForModel(model);
  return (
    <form key={formVersion} onSubmit={(event) => { event.preventDefault(); void submit(new FormData(event.currentTarget)); }} className="generation-form create-generation-form creation-studio quick-create">
      <fieldset className="creation-controls" disabled={busy}><div className="creation-fields">
        <section className="create-card studio-prompt-panel">
          <div className="studio-section-heading"><span className="studio-step">1</span><div><h2>Describe your content</h2><p>A clear idea is all you need to start.</p></div></div>
          {activeInitial.sourceLabel !== "Direct generation" && <div className="studio-source"><span>{activeInitial.sourceLabel}</span><b>{activeInitial.sourceTitle}</b></div>}
          <label className="studio-prompt-label">Generation prompt<textarea aria-label="Generation prompt" required name="prompt" value={promptInput} onChange={event => setPromptInput(event.target.value)} placeholder="Describe your subject, the message and the style you want. For example: a warm, natural product demo showing how our coffee fits into a busy morning." /></label>
          <div className="studio-publishing-copy">
            <div className="studio-copy-field">
              <div className="studio-copy-heading"><label htmlFor="creation-caption">Caption</label><div className="studio-copy-mode" role="group" aria-label="Caption source"><div className={`studio-generated-choice${captionMode === "generated" ? " is-selected" : ""}`}><button type="button" aria-pressed={captionMode === "generated"} onClick={() => setCaptionMode("generated")}>Generated</button><select aria-label="Caption model" value={copyModel} disabled={modelsLoading || !writingOptions.length || (captionMode !== "generated" && !(requiresPromptReview && kind === "video"))} onChange={event => kind === "text" ? changeModel(event.target.value) : setCopyModel(event.target.value)}>{!writingOptions.length && <option value="">{modelsLoading ? "Checking…" : "Unavailable"}</option>}{writingOptions.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></div><button type="button" aria-pressed={captionMode === "user"} onClick={() => setCaptionMode("user")}>User input</button></div></div>
              <textarea rows={5} id="creation-caption" aria-label="Caption" name="caption" disabled={captionMode === "generated"} value={captionMode === "user" ? captionInput : ""} onChange={event => setCaptionInput(event.target.value)} placeholder={captionMode === "generated" ? "Generated when you create content" : "Write your caption, or leave empty to generate"}/>
            </div>
            <div className="studio-copy-field">
              <div className="studio-copy-heading"><label htmlFor="creation-hashtags">Hashtags</label><div className="studio-copy-mode" role="group" aria-label="Hashtags source"><div className={`studio-generated-choice${hashtagsMode === "generated" ? " is-selected" : ""}`}><button type="button" aria-pressed={hashtagsMode === "generated"} onClick={() => setHashtagsMode("generated")}>Generated</button><select aria-label="Hashtags model" value={copyModel} disabled={modelsLoading || !writingOptions.length || (hashtagsMode !== "generated" && !(requiresPromptReview && kind === "video"))} onChange={event => kind === "text" ? changeModel(event.target.value) : setCopyModel(event.target.value)}>{!writingOptions.length && <option value="">{modelsLoading ? "Checking…" : "Unavailable"}</option>}{writingOptions.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></div><button type="button" aria-pressed={hashtagsMode === "user"} onClick={() => setHashtagsMode("user")}>User input</button></div></div>
              <textarea rows={2} id="creation-hashtags" aria-label="Hashtags" name="hashtags" disabled={hashtagsMode === "generated"} value={hashtagsMode === "user" ? hashtagsInput : ""} onChange={event => setHashtagsInput(event.target.value)} placeholder={hashtagsMode === "generated" ? "Generated when you create content" : "#YourBrand #YourTopic"}/>
            </div>
            {requiresPromptReview && kind === "video" && <p>The selected writing model also prepares your video prompt.</p>}
          </div>
          {onUsePlan && <button type="button" className="linkish" onClick={onUsePlan}>Load from Content Plan</button>}
        </section>
        <section className="create-card studio-settings-panel">
          <div className="studio-section-heading"><span className="studio-step">2</span><div><h2>Choose your output</h2><p>Ready-to-use defaults. Adjust if needed.</p></div></div>
          <div className="studio-type-options" role="group" aria-label="Content type">{(["video","image","text"] as const).map(value => <button key={value} type="button" aria-pressed={kind === value} className={kind === value ? "on" : ""} onClick={() => changeKind(value)}>{value === "video" ? <Film size={32}/> : value === "image" ? <ImageIcon size={32}/> : <FileText size={32}/>}<span>{value === "text" ? "Text post" : value === "image" ? "Image" : "Video"}</span></button>)}</div>
          <fieldset className="studio-platform-options"><legend>Primary platform</legend><div>{Array.from(new Set([...platforms,"YouTube",platform])).map(value => <label key={value}><input type="radio" name="platform" value={value} checked={platform === value} onChange={() => setPlatform(value as Platform)}/><span><PlatformIcon platform={value}/>{value}</span></label>)}</div></fieldset>
          <div className="studio-output-controls">
          <div className="studio-setting-pair studio-model-selection"><label>Model<select aria-label="Generation model" value={model} disabled={modelsLoading || !modelOptions.length || (kind === "text" && !needsCopy)} onChange={event => changeModel(event.target.value)}>{!modelOptions.length && <option value="">{modelsLoading ? "Checking models…" : "No available models"}</option>}{modelOptions.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label></div>
          <div className="studio-format-options">
            {kind === "video" && <div className="studio-duration">
              <div className="studio-duration-heading"><label htmlFor="creation-duration">Duration</label><output htmlFor="creation-duration">{duration} s</output></div>
              {durationOptions.length > 1 ? <input id="creation-duration" type="range" aria-label="Duration" aria-valuetext={`${duration} seconds`} name="duration" min={durationOptions[0]} max={durationOptions[durationOptions.length - 1]} step={1} value={duration} onChange={event => setDuration(event.target.value)}/> : <><input id="creation-duration" type="hidden" name="duration" value={duration}/><p className="studio-duration-fixed" title="This model uses a fixed duration"><Clock3 size={16}/>Fixed</p></>}
              <div className={`studio-duration-limits${durationOptions.length === 1 ? " is-fixed" : ""}`} aria-hidden="true"><span>{durationOptions[0]} s</span><span>{durationOptions[durationOptions.length - 1]} s</span></div>
            </div>}
            {kind !== "text" && <label>Aspect ratio<select aria-label="Aspect ratio" name="aspectRatio" value={aspectRatio} onChange={event => setAspectRatio(event.target.value)}>{(kind === "video" ? ["9:16","16:9"] : ["1:1","4:5","16:9","9:16"]).map(value => <option key={value}>{value}</option>)}</select></label>}
            {kind === "image" && <label>Variants<select aria-label="Variants" name="variants" value={variants} onChange={event => setVariants(event.target.value)}>{["1","2","3","4"].map(value => <option key={value}>{value}</option>)}</select></label>}
            {kind === "text" && <><label>Tone<select aria-label="Tone" name="tone" value={tone} onChange={event => setTone(event.target.value)}>{["Practical founder-led","Educational","Contrarian","Executive concise"].map(value => <option key={value}>{value}</option>)}</select></label><label>Length<select aria-label="Length" name="length" value={length} onChange={event => setLength(event.target.value)}>{["Short","Medium","Long"].map(value => <option key={value}>{value}</option>)}</select></label></>}
          </div>
          </div>
          {modelsLoading && <div className="studio-model-availability"><span role="status">Checking available models…</span></div>}
        </section>
        <section className="create-card studio-persona-panel" aria-label="Persona for this content">
          <div className="studio-persona-heading"><div className="studio-section-heading"><span className="studio-step">3</span><div><h2>Persona</h2><p>{persona?.displayName || "Saved persona"}</p></div></div><button type="button" className="studio-switch" role="switch" aria-label="Use Persona" aria-checked={usePersona} onClick={() => setUsePersona(current => !current)}><span className="studio-switch-track" aria-hidden="true"/><span>{usePersona ? "On" : "Off"}</span></button></div>
          <section className="studio-persona-assets" aria-label="Persona assets">
            <div className="studio-assets-heading"><h3>Assets <small>Optional</small></h3></div>
            {(!usePersona || !visualAssetsEnabled) && <p>{!usePersona ? "Turn on Persona to use your saved assets. Your selections are kept." : "Text posts use your voice and audience. Assets are used for images and videos."}</p>}
            <div className="studio-persona-columns">{([
              {role:"logo",title:"Logo",icon:Sparkles}, {role:"product photo",title:"Product photos",icon:ImageIcon},
              {role:"avatar/persona",title:"Person / avatar",icon:UserRound}, {role:"audio",title:"Audio",icon:Mic}
            ] as const).map(({role,title,icon:Icon}) => {
              const assets = personaAssets.filter(asset => asset.role === role);
              return <section className="studio-persona-column" key={role} aria-label={title}><h4>{title}</h4>{assets.length ? assets.map(asset => {
                const index = personaAssets.findIndex(item => item.id === asset.id);
                const available = usePersona && visualAssetsEnabled && (kind === "video" || asset.role !== "audio");
                const selected = selectedPersonaAssetIds.includes(asset.id);
                return <button type="button" className="studio-persona-asset" key={asset.id} role="switch" aria-label={`Use asset ${index + 1}: ${asset.label || asset.fileName || asset.role}`} aria-checked={available && selected} disabled={!available} onClick={() => setSelectedPersonaAssetIds(current => selected ? current.filter(id => id !== asset.id) : [...current, asset.id])}>
                  <span className="studio-asset-check" aria-hidden="true">{available && selected && <Check size={14}/>}</span>
                  {asset.role === "audio" ? <span className="studio-asset-icon"><Mic size={28}/></span> : <img src={asset.url} alt=""/>}
                  <b>{asset.label || asset.fileName || `Asset ${index + 1}`}</b>
                  <small>{asset.role === "audio" && kind === "image" ? "Video only" : available && selected ? "Selected" : "Not selected"}</small>
                </button>;
              }) : <button type="button" className="studio-persona-asset is-empty" role="switch" aria-label={`Use ${title}: not uploaded`} aria-checked={false} disabled><span className="studio-asset-icon"><Icon size={28}/></span><b>Not uploaded</b><small>Unavailable</small></button>}</section>;
            })}</div>
          </section>
        </section>
        <footer className="studio-submit-bar">
          <div><span className="studio-output-summary"><PlatformIcon platform={platform}/>{platform} · {kind === "text" ? "Text post" : kind === "image" ? "Image" : "Video"}{kind !== "text" && ` · ${aspectRatio}`}{kind === "video" && ` · ${duration}s`}</span>{(submitError || modelError || draftError) && <p className="provider-error" role="alert">{submitError || modelError || draftError}</p>}</div>
          <div className="row-actions">{onCancel && <button type="button" onClick={onCancel}>Cancel</button>}<button type="submit" className="primary" disabled={busy || !modelsReady || !draftReady}><Wand2 size={18}/>{busy ? <AnimatedDots label={busyLabel}/> : submitLabel}</button></div>
        </footer>
      </div></fieldset>

    </form>
  );
}

function AssetUploadBox({ icon, title, helper, role, refs, onChange }: { icon: ReactNode; title: string; helper: string; role: AssetReference["role"]; refs: AssetReference[]; onChange: (role: AssetReference["role"], file?: File | null) => void }) {
  const selected = refs.find((item) => item.role === role);
  const accept = role === "audio" ? "audio/*" : "image/*";
  return (
    <label className={`upbox ${selected ? "selected" : ""}`}>
      <input type="file" accept={accept} onChange={(event) => onChange(role, event.currentTarget.files?.[0])} />
      {selected && selected.file.type.startsWith("image/") ? <img className="upload-thumb" src={selected.previewUrl} alt={`${title} preview`} /> : icon}
      <b>{title}</b>
      <span>{selected?.fileName || helper}</span>
    </label>
  );
}

function ReferenceAssetPicker({ personaAssets, selectedIds, onTogglePersona, uploadRefs, onUploadChange, video }: { personaAssets: PersonaMediaAsset[]; selectedIds: string[]; onTogglePersona: (id: string, checked: boolean) => void; uploadRefs: AssetReference[]; onUploadChange: (role: ReferenceRole, file?: File | null) => void; video: boolean }) {
  const allowedRoles: ReferenceRole[] = video ? ["product photo", "avatar/persona", "logo", "audio"] : ["product photo", "avatar/persona", "logo"];
  const filtered = personaAssets.filter((asset) => allowedRoles.includes(asset.role));
  return (
    <div className="reference-picker">
      <div className="clbl">Choose from Persona</div>
      <div className="persona-reference-grid">
        {filtered.map((asset) => (
          <label className={`persona-reference-card ${selectedIds.includes(asset.id) ? "on" : ""}`} key={asset.id}>
            <input type="checkbox" checked={selectedIds.includes(asset.id)} onChange={(event) => onTogglePersona(asset.id, event.target.checked)} />
            {asset.contentType?.startsWith("audio/") || asset.role === "audio" ? <div className="audio-chip"><Mic size={15} />Audio</div> : <img src={asset.url} alt={asset.label || asset.fileName} />}
            <span>{asset.label || asset.fileName}</span>
            <small>{referenceLabelForRole(asset.role)}</small>
          </label>
        ))}
        {filtered.length === 0 && <div className="empty-state compact">No saved persona assets for this content type yet.</div>}
      </div>
      <div className="clbl">Or upload for this generation</div>
      <div className="upload-pair three">
        <AssetUploadBox icon={<Palette size={18} />} title="Product photo" helper="Optional visual reference" role="product photo" refs={uploadRefs} onChange={onUploadChange} />
        <AssetUploadBox icon={<UserRound size={18} />} title="Override avatar" helper="Optional persona reference" role="avatar/persona" refs={uploadRefs} onChange={onUploadChange} />
        <AssetUploadBox icon={<Sparkles size={18} />} title="Logo" helper="Optional brand mark" role="logo" refs={uploadRefs} onChange={onUploadChange} />
        {video && <AssetUploadBox icon={<Mic size={18} />} title="Audio" helper="Optional audio reference" role="audio" refs={uploadRefs} onChange={onUploadChange} />}
      </div>
    </div>
  );
}

function GenerationModal({ brief, personaAssets, onClose, onStart, onSubmit }: { brief: Brief; personaAssets: PersonaMediaAsset[]; onClose: () => void; onStart?: (generation: PendingGeneration) => void; onSubmit: (payload: Record<string, unknown>) => Promise<void> }) {
  const kind = planContentKind(brief.format);
  const initial: CreateContentInitial = {
    sourceLabel: "Content plan",
    sourceTitle: brief.topic,
    sourceDescription: brief.description || brief.hooks?.[0] || brief.format,
    kind,
    duration: brief.duration || defaultPlanDuration(brief.format) || 8,
    aspectRatio: defaultAspectRatioForFormat(brief.format),
    prompt: defaultGenerationPrompt(brief, kind),
    caption: defaultCaption(brief),
    hashtags: defaultHashtags(brief),
    platform: brief.platforms[0] || defaultPlatformForKind(kind)
  };
  return (
    <div className="modal-backdrop">
      <section className="generation-modal">
        <div className="modal-head">
          <div>
            <div className="clbl">Create final asset</div>
            <h3>{brief.topic}</h3>
            <p>Fields are prefilled from this content plan. Confirm them to send the asset to Publish.</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>x</button>
        </div>
        <CreateContentModule initial={initial} personaAssets={personaAssets} onCancel={onClose} onStart={onStart} submitLabel="Create asset" onSubmit={(payload) => onSubmit({ ...payload, id: brief.id })} />
      </section>
    </div>
  );
}

function ResearchContentComposer({ initial, draftKey, persona, personaAssets, run, onClose, onComplete, setPendingGeneration }: { initial: CreateContentInitial; draftKey: string; persona?: PersonaProfile; personaAssets: PersonaMediaAsset[]; run: (a: string, p?: Record<string, unknown>, m?: string) => Promise<any>; onClose: () => void; onComplete: () => void; setPendingGeneration: (generation: PendingGeneration | null) => void }) {
  const composerRef = useRef<HTMLDivElement>(null);
  const hasReviewed = useRef(false);
  const [promptReview, setPromptReview] = useState<{ videoPrompt: string } | null>(null);
  const [pendingPayload, setPendingPayload] = useState<Record<string, unknown> | null>(null);
  const [generating, setGenerating] = useState(false);
  const [submissionError, setSubmissionError] = useState("");
  const reviewing = Boolean(promptReview);
  useEffect(() => {
    if (!reviewing && !hasReviewed.current) return;
    hasReviewed.current = true;
    const prompt = composerRef.current?.querySelector<HTMLTextAreaElement>(reviewing ? ".g01-review textarea" : "textarea[name=prompt]");
    prompt?.focus({ preventScroll: true });
    prompt?.scrollIntoView({ block: "center", behavior: "auto" });
  }, [reviewing]);
  const queueGeneration = async (payload: Record<string, unknown>) => {
    setSubmissionError("");
    setPendingGeneration({
        title: initial.sourceTitle,
        description: "Preparing provider generation from the selected research result.",
        kind: String(payload.generationType || initial.kind) as GenerationKind,
        model: String(payload.generationModel || initial.model || ""),
        startedAt: Date.now()
    });
    const result = await run("generateDirectContent", {
      ...payload,
      sourceResultId: initial.sourceResultId,
      sourceUrl: initial.sourceUrl,
      sourceTitle: initial.sourceTitle,
      sourceThumbnailUrl: initial.sourceThumbnailUrl,
      sourceMediaUrl: initial.sourceMediaUrl,
      sourceMediaType: initial.sourceMediaType
    }, "Generation queued in Publish");
    setPendingGeneration(null);
    if (!result) {
      setSubmissionError("We could not queue this content. Your edits are still here; try again when ready.");
      return false;
    }
    clearCreateContentDraft(draftKey);
    onComplete();
    return true;
  };
  const prepareGeneration = async (payload: Record<string, unknown>) => {
    setSubmissionError("");
    if (payload.generationType !== "video") {
      await queueGeneration(payload);
      return;
    }
    const result = await run("refineResearchVideoPrompt", {
      ...payload,
      sourceUrl: initial.sourceUrl,
      sourceTitle: initial.sourceTitle,
      sourceMediaUrl: initial.sourceMediaUrl,
      sourceMediaType: initial.sourceMediaType
    }, "Final video prompt prepared");
    const finalPrompt = String(result?.videoPrompt || "").trim();
    if (!finalPrompt) { setSubmissionError("The prompt could not be prepared. Your edits are still here; try again."); return; }
    setPendingPayload({ ...payload, prompt: finalPrompt });
    setPromptReview({ videoPrompt: finalPrompt });
  };
  const confirmVideoPrompt = async () => {
    if (!pendingPayload || generating) return;
    setGenerating(true);
    try {
      await queueGeneration(pendingPayload);
    } finally {
      setGenerating(false);
    }
  };
  return (
    <div ref={composerRef} className="research-content-composer" aria-label="Create from research">
      <section>
        {promptReview && <div className="create-card">
          <div>
            <div className="clbl">Review before generating</div>
            <h3>Your video prompt</h3>
            <p>Review your refined prompt. Video generation starts only when you choose Generate video.</p>
          </div>
        </div>}
        {submissionError && <p className="provider-error inline" role="alert">{submissionError}</p>}
        {promptReview && (
          <div className="g01-review">
            <label>Video prompt<textarea readOnly value={promptReview.videoPrompt} /></label>
            <div className="ftrow">
              <div>{promptReview.videoPrompt.length} prompt characters</div>
              <div className="row-actions">
                <button type="button" onClick={() => { setPromptReview(null); setPendingPayload(null); }} disabled={generating}>Back to editing</button>
                <button type="button" className="primary" onClick={() => void confirmVideoPrompt()} disabled={generating}><Check size={14} />{generating ? <AnimatedDots label="Queuing" /> : "Generate video"}</button>
              </div>
            </div>
          </div>
        )}
        <div hidden={Boolean(promptReview)}>
          <CreateContentModule draftKey={draftKey} requiresPromptReview initial={initial} persona={persona} personaAssets={personaAssets} submitLabel="Generate" busyLabel={initial.kind === "video" ? "Preparing your prompt" : "Sending to Publish"} onSubmit={prepareGeneration} />
        </div>
      </section>
    </div>
  );
}

function CreateContentPanel({ sourceId, data, run, onClose, onComplete, setPendingGeneration }: { sourceId: string | null; data: AppData; run: (a: string, p?: Record<string, unknown>, m?: string) => Promise<any>; onClose: () => void; onComplete: () => void; setPendingGeneration: (generation: PendingGeneration | null) => void }) {
  const draftKey = createContentDraftKey(data.user.id, data.workspace.id, sourceId);
  const defaultInitial: CreateContentInitial = {
    sourceLabel: "Direct generation",
    sourceTitle: "Generate from scratch",
    sourceDescription: "Use this to create a new asset directly. Your outputs stay in My Contents after generation starts.",
    kind: "video",
    duration: 8,
    aspectRatio: "9:16",
    prompt: "",
    caption: "",
    hashtags: "",
    platform: "TikTok"
  };
  const source = sourceId ? data.competitorResults.find(item => item.id === sourceId) : undefined;
  if (sourceId && !source) return <div className="create-page"><div className="empty-state" role="status">This research result is no longer available. Open Research to select another result.</div></div>;
  const initial = source ? createInitialFromResearchResult(source, data.promptTemplates) : defaultInitial;
  return (
    <div className="create-page">
      {source ? <ResearchContentComposer draftKey={draftKey} initial={initial} persona={data.personaProfile} personaAssets={data.personaProfile.mediaAssets || []} run={run} onClose={onClose} onComplete={onComplete} setPendingGeneration={setPendingGeneration} /> : <CreateContentModule
        initial={initial}
        draftKey={draftKey}
        persona={data.personaProfile}
        personaAssets={data.personaProfile.mediaAssets || []}
        onSubmit={async (payload) => {
          const result = await run("generateDirectContent", {
            ...payload,
            sourceResultId: initial.sourceResultId,
            sourceUrl: initial.sourceUrl,
            sourceTitle: initial.sourceTitle,
            sourceThumbnailUrl: initial.sourceThumbnailUrl,
            sourceMediaUrl: initial.sourceMediaUrl,
            sourceMediaType: initial.sourceMediaType
          }, "Generation queued in Publish");
          setPendingGeneration(null);
          if (!result) throw new Error("Could not queue content. Your edits are still here; please try again.");
          clearCreateContentDraft(draftKey);
          onComplete();
        }}
      />}
    </div>
  );
}

function DramaWorkspacePanel({ src, title, refresh }: { src: string; title: string; refresh: () => Promise<void> }) {
  useEffect(() => {
    const onDramaQueueUpdate = (event: MessageEvent) => {
      if (
        event.origin === window.location.origin &&
        event.data?.type === "cabuild:drama-queue-updated"
      ) {
        void refresh();
      }
    };
    window.addEventListener("message", onDramaQueueUpdate);
    return () => window.removeEventListener("message", onDramaQueueUpdate);
  }, [refresh]);
  return (
    <section className="contents-studio-shell" aria-label={title + " workspace"}>
      <iframe className="contents-studio-frame" src={src} title={title} />
    </section>
  );
}

function PublishPanel({ data, run, pendingGeneration, onCreate, generationVersion, onSaveCopy, onEditingChange, active }: { active: boolean; onEditingChange: (editing: boolean) => void; onSaveCopy: (id: string, draft: ContentCopyDraft) => Promise<PublishItem>; generationVersion: number; data: AppData; run: (a: string, p?: Record<string, unknown>, m?: string) => Promise<void>; pendingGeneration: PendingGeneration | null; onCreate: () => void }) {
  const [layout, setLayout] = useState<"grid" | "rows">("grid");
  const layoutKey = `cabuild:content-layout:${data.workspace.id}`;
  useEffect(() => {
    try { setLayout(localStorage.getItem(layoutKey) === "rows" ? "rows" : "grid"); }
    catch { setLayout("grid"); }
  }, [layoutKey]);
  const changeLayout = (value: "grid" | "rows") => {
    setLayout(value);
    try { localStorage.setItem(layoutKey, value); } catch { /* Still usable when browser storage is unavailable. */ }
  };
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sort, setSort] = useState("newest");
  useEffect(() => { if (generationVersion) { setSearch("");setTypeFilter("all");setStatusFilter("all");setSort("newest"); } }, [generationVersion]);
  const [infoId, setInfoId] = useState<string | null>(null);
  useEffect(() => { if (!active) setInfoId(null); }, [active]);
  const [generationNotice, setGenerationNotice] = useState("");
  const notifiedRef = useRef<Set<string>>(new Set());
  const runRef = useRef(run);
  useEffect(() => {
    runRef.current = run;
  }, [run]);

  const queue = [...contentCreatorQueue(data.publishQueue, data.assets)].sort((a, b) => new Date(b.createdAt || b.scheduledAt).getTime() - new Date(a.createdAt || a.scheduledAt).getTime());
  const infoItem = queue.find(item => item.id === infoId);
  const presentationFor = (item: PublishItem) => {
    const asset = data.assets.find(entry => entry.id === item.assetId);
    return contentPresentation(item, asset, data.briefs.find(brief => brief.id === asset?.briefId));
  };
  const visibleQueue = queue.filter(item => {
    const asset = data.assets.find(entry => entry.id === item.assetId);
    const type = item.generationType || (asset?.type === "video" || asset?.type === "ugc" ? "video" : asset?.type === "image" || asset?.type === "carousel" ? "image" : "text");
    return (typeFilter === "all" || type === typeFilter) && (statusFilter === "all" || item.status === statusFilter) &&
      [item.title, item.caption, presentationFor(item).description, item.platform, item.generationModel].filter(Boolean).join(" ").toLowerCase().includes(search.trim().toLowerCase());
  }).sort((a, b) => {
    const byDate = new Date(a.createdAt || a.scheduledAt).getTime() - new Date(b.createdAt || b.scheduledAt).getTime();
    return (sort === "oldest" ? byDate : sort === "title" ? presentationFor(a).title.localeCompare(presentationFor(b).title) : sort === "title-desc" ? presentationFor(b).title.localeCompare(presentationFor(a).title) : -byDate) || a.id.localeCompare(b.id);
  });
  const startIds = queue
    .map((item) => {
      const asset = data.assets.find((entry) => entry.id === item.assetId);
      return item.status === "generating" && asset?.provider === "kie" && !asset.providerTaskId && !asset.generationSettings?.automationJobId && !asset.generationSettings?.sourceWatcherId ? asset.id : "";
    })
    .filter(Boolean)
    .join(",");
  const pollIds = queue
    .map((item) => {
      const asset = data.assets.find((entry) => entry.id === item.assetId);
      return item.status === "generating" && asset?.providerTaskId ? asset.id : "";
    })
    .filter(Boolean)
    .join(",");
  useEffect(() => {
    const ids = startIds.split(",").filter(Boolean);
    if (ids.length === 0) return;
    ids.forEach((id) => runRef.current("startAssetGeneration", { id }, ""));
  }, [startIds]);
  useEffect(() => {
    const ids = pollIds.split(",").filter(Boolean);
    if (ids.length === 0) return;
    let cancelled = false;
    const poll = () => {
      if (cancelled) return;
      ids.forEach((id) => runRef.current("pollAsset", { id }, ""));
    };
    poll();
    const timer = window.setInterval(poll, 8000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [pollIds]);
  useEffect(() => {
    queue.forEach((item) => {
      if (!["done", "failed"].includes(item.status) || notifiedRef.current.has(item.id)) return;
      const createdAt = new Date(item.createdAt || item.scheduledAt).getTime();
      if (Date.now() - createdAt > 1000 * 60 * 60) {
        notifiedRef.current.add(item.id);
        return;
      }
      notifiedRef.current.add(item.id);
      setGenerationNotice(item.status === "done" ? `${item.title} is ready in My Contents.` : `${item.title} failed. Open Logs for the provider error.`);
    });
    if (!generationNotice) return;
    const timer = window.setTimeout(() => setGenerationNotice(""), 7000);
    return () => window.clearTimeout(timer);
  }, [queue, generationNotice]);
  return (
    <div className="publish-page">

      {infoItem && <ContentInfo key={infoItem.id} onEditingChange={onEditingChange} onSaveCopy={onSaveCopy} item={infoItem} asset={data.assets.find(asset => asset.id === infoItem.assetId)} brief={data.briefs.find(brief => brief.id === data.assets.find(asset => asset.id === infoItem.assetId)?.briefId)} onClose={() => setInfoId(null)} />}
      <CreatorPageHeader title="My Contents" art="library"><a className="button" href="/?view=upload">Go to Uploading</a><button id="content-editor-toggle" type="button" className="primary" onClick={onCreate}><Plus size={17}/>Create Content</button></CreatorPageHeader>
      {generationNotice && <div className="generation-notice">{generationNotice}</div>}
      <section id="content-library" tabIndex={-1} className="content-library-filters" aria-label="Filter and sort contents">
        <div className="library-view-heading"><h2><Clock3 size={20}/>Content history</h2><div className="library-view-actions"><span aria-live="polite">{visibleQueue.length} of {queue.length} records</span><div className="library-layout-switch" role="group" aria-label="Content layout"><button type="button" aria-label="Grid view" aria-pressed={layout === "grid"} onClick={() => changeLayout("grid")}><LayoutGrid size={16} aria-hidden="true" />Grid</button><button type="button" aria-label="Rows view" aria-pressed={layout === "rows"} onClick={() => changeLayout("rows")}><List size={16} aria-hidden="true" />Rows</button></div></div></div>
        <div className="creator-library-toolbar">
          <label className="creator-library-search"><Search size={16} /><input type="search" aria-label="Search contents" placeholder="Search contents" value={search} onChange={event => setSearch(event.target.value)} /></label>
          <CreatorFilterSelect label="Type" accessibleLabel="Media type" value={typeFilter} defaultValue="all" onChange={setTypeFilter} options={[{ value:"all", label:"All media" }, { value:"video", label:"Video" }, { value:"image", label:"Image" }, { value:"text", label:"Text" }]} />
          <CreatorFilterSelect label="Filter" accessibleLabel="Status" value={statusFilter} defaultValue="all" onChange={setStatusFilter} options={["all","generating","done","failed","draft","scheduled","published"].map(value => ({ value, label:value === "all" ? "All statuses" : value === "done" ? "Ready" : value.charAt(0).toUpperCase() + value.slice(1) }))} />
          <div className="creator-library-sort">
            <CreatorFilterSelect label="Sort" accessibleLabel="Sort contents" value={sort} defaultValue="newest" onChange={setSort} options={[{ value:"newest", label:"Newest" }, { value:"oldest", label:"Oldest" }, { value:"title", label:"Title A–Z" }, { value:"title-desc", label:"Title Z–A" }]} />
            <button type="button" className="creator-library-reset" aria-label="Reset" title="Reset search and filters" onClick={() => { setSearch(""); setTypeFilter("all"); setStatusFilter("all"); setSort("newest"); }}><RotateCcw size={17} aria-hidden="true" /></button>
          </div>
        </div>
      </section>
      <div className={`publish-list${layout === "rows" ? " publish-list-rows" : ""}`}>
        {pendingGeneration && (
          <article className="publish-card with-video pending-publish-card">
            <div className="image-thumb pending">
              {pendingGeneration.kind === "video" ? <Film size={22} /> : pendingGeneration.kind === "image" ? <Palette size={22} /> : <FileText size={22} />}
              <span><AnimatedDots label="Preparing generation" /></span>
            </div>
            <div className="publish-main">
              <div className="publish-icon">{pendingGeneration.kind === "video" ? <Film size={18} /> : pendingGeneration.kind === "image" ? <Palette size={18} /> : <FileText size={18} />}</div>
              <div>
                <h3>Creating your {pendingGeneration.kind === "text" ? "post" : pendingGeneration.kind}</h3>
                <p>{pendingGeneration.description}</p>
                <div className="publish-tags">
                  <span>{pendingGeneration.kind}</span>
                  <span>{pendingGeneration.model}</span>

                </div>
                <small className="generation-help">You can leave this page. Generation continues in the background and this row updates automatically.</small>
              </div>
            </div>
            <div className="publish-actions">
              <span className="status generating"><AnimatedDots label="Generating" /></span>
              <span className="auto-poll"><RefreshCcw size={13} /><AnimatedDots label="Preparing" /></span>
            </div>
          </article>
        )}
        {visibleQueue.map(item => {
          const asset = data.assets.find(entry => entry.id === item.assetId);
          return <ContentOutputCard key={item.id} item={item} asset={asset} brief={data.briefs.find(brief => brief.id === asset?.briefId)} onOpen={() => setInfoId(item.id)} />;
        })}
        {queue.length === 0 && !pendingGeneration && <div className="empty-state">No content yet. Choose Create Content above to make your first image, video or post.</div>}
        {queue.length > 0 && visibleQueue.length === 0 && <div className="empty-state" role="status">No contents match these filters. Try another search or reset your filters.</div>}
      </div>

    </div>
  );
}

function SourceMediaPreviewPanel({ source, onClose }: { source: SourceMediaPreview; onClose: () => void }) {
  const [mediaFailed, setMediaFailed] = useState(false);
  const playable = source.mediaUrl || "";
  const isVideo = source.mediaType === "video" || /\.(mp4|webm|mov|m3u8)(\?|$)/i.test(playable);
  const isImage = source.mediaType === "image" || /\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(playable);
  const imageUrl = isImage && playable ? playable : source.thumbnailUrl;
  const displayImageUrl = proxiedMediaUrl(imageUrl);
  return (
    <ContentDialog title="Media preview" description={source.platform || "Research source"} onClose={onClose}>
      <section className="source-media-popup">
        <h3>{source.title}</h3>
        {!mediaFailed && playable && isVideo ? (
          <video src={playable} controls autoPlay playsInline onError={() => setMediaFailed(true)} />
        ) : !mediaFailed && displayImageUrl ? (
          <img className="asset-preview-image" onError={() => setMediaFailed(true)} src={displayImageUrl} alt={`${source.title} source preview`} />
        ) : (
          <div className="source-media-empty">
            <Film size={28} />
            <b>{mediaFailed ? "This media preview could not be loaded" : "No media preview is available"}</b>
            <span>The original post can still be opened for comparison.</span>
          </div>
        )}
        {source.description && <p className="source-media-description">{source.description}</p>}
        <div className="modal-actions">
          {source.sourceUrl && <a className="asset-link" href={source.sourceUrl} target="_blank" rel="noreferrer"><ExternalLink size={14} />Open original post</a>}
          {playable && <a className="asset-link" href={playable} target="_blank" rel="noreferrer"><ExternalLink size={14} />Open media file</a>}
          <button type="button" onClick={onClose}>Close</button>
        </div>
      </section>
    </ContentDialog>
  );
}

function AssetPreviewPanel({ asset, onClose }: { asset: Asset; onClose: () => void }) {
  const [unavailable, setUnavailable] = useState(false);
  const isImage = asset.type === "image" || asset.type === "carousel";
  return <ContentDialog title={isImage ? "Image preview" : "Video preview"} description={asset.title} onClose={onClose}>
    <section className="source-media-popup">
      {unavailable ? <div className="source-media-empty"><b>Preview could not be loaded</b><span>You can still try downloading the original file.</span></div> : isImage ? <img className="asset-preview-image" src={asset.assetUrl} alt={asset.title} onError={() => setUnavailable(true)} /> : <video src={asset.assetUrl} controls autoPlay playsInline onError={() => setUnavailable(true)} />}
      <div className="modal-actions"><a className="asset-link" href={"/api/assets/" + asset.id + "/download"}>{isImage ? "Download image" : "Download MP4"}</a><button type="button" onClick={onClose}>Close</button></div>
    </section>
  </ContentDialog>;
}
function LogPanel({ data }: { data: AppData }) {
  const [provider, setProvider] = useState("all");
  const [status, setStatus] = useState("all");
  const providers = Array.from(new Set((data.debugLogs || []).map((item) => item.provider).filter(Boolean))) as string[];
  const logs = (data.debugLogs || []).filter((item) => (provider === "all" || item.provider === provider) && (status === "all" || item.status === status));
  return (
    <div className="log-page">
      <CreatorPageHeader title="Logs" art="text"><div className="log-filters">
          <label>Provider<select value={provider} onChange={(event) => setProvider(event.target.value)}>
            <option value="all">All providers</option>
            {providers.map((item) => <option key={item} value={item}>{item}</option>)}
          </select></label>
          <label>Status<select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="all">All statuses</option>
            <option value="started">Started</option>
            <option value="success">Success</option>
            <option value="failed">Failed</option>
            <option value="info">Info</option>
          </select></label>
        </div>
      </CreatorPageHeader>
      <div className="log-list">
        {logs.map((item) => (
          <article className="log-row" key={item.id}>
            <div className={`log-status ${item.status}`} />
            <div className="log-main">
              <div className="log-head">
                <div>
                  <b>{item.label}</b>
                  <span>{item.action}{item.provider ? ` - ${item.provider}` : ""}</span>
                </div>
                <time>{new Date(item.createdAt).toLocaleString()}</time>
              </div>
              {item.error && <div className="provider-error inline">{item.error}</div>}
              {item.prompt && (
                <details className="log-details">
                  <summary>Prompt sent</summary>
                  <pre>{item.prompt}</pre>
                </details>
              )}
              {item.details && Object.keys(item.details).length > 0 && (
                <details className="log-details">
                  <summary>Payload / result details</summary>
                  <pre>{JSON.stringify(item.details, null, 2)}</pre>
                </details>
              )}
            </div>
          </article>
        ))}
        {logs.length === 0 && <div className="empty-state">No logs match the selected filters.</div>}
      </div>
      <PanelCard title="Recent activity">
        {data.activity.map((item) => <div className="activity-row" key={item.id}><Check size={14} />{item.message}</div>)}
      </PanelCard>
    </div>
  );
}

function AutomationPanel({ data, run, refresh }: { data: AppData; run: (a: string, p?: Record<string, unknown>, m?: string) => Promise<any>; refresh: () => Promise<void> }) {
  const [automationMode, setAutomationMode] = useState<"scheduled" | "sources">("sources");
  const [pageMode,setPageMode]=useState("list");
  const [selectedId,setSelectedId]=useState("");
  const [busy,setBusy]=useState(false);
  const [formError,setFormError]=useState("");
  const saving=useRef(false);
  const submitting=useRef(false);
  const dataRef=useRef(data);dataRef.current=data;
  const formHeading=useRef<HTMLDivElement>(null);
  const selected=automationMode === "sources" ? data.automationSourceWatchers?.find(row=>row.id===selectedId) : data.automationRules?.find(row=>row.id===selectedId);
  const editing=pageMode === "edit" ? selected : undefined;
  const sourceEditing=automationMode === "sources" ? editing as AutomationSourceWatcher | undefined : undefined;
  const ruleEditing=automationMode === "scheduled" ? editing as AutomationRule | undefined : undefined;
  const [savedReferences,setSavedReferences]=useState<GenerationAssetReference[]>([]);
  const [formRevision,setFormRevision]=useState(0);
  const changePage=(mode:string,kind: "sources" | "scheduled" = automationMode,id="")=>{
    setAutomationMode(kind);setSelectedId(id);setPageMode(mode);setFormError("");
    const url=new URL(window.location.href);url.searchParams.set("view","automation");url.searchParams.set("automation",mode);url.searchParams.set("automationType",kind);if(id)url.searchParams.set("automationId",id);else url.searchParams.delete("automationId");window.history.pushState({...window.history.state},"",url);
    window.scrollTo({top:0});document.querySelector<HTMLElement>(".main")?.scrollTo({top:0});
  };
  const begin=(kind:"sources"|"scheduled",id="")=>{
    const row=kind === "sources"?data.automationSourceWatchers.find(row=>row.id===id):data.automationRules.find(row=>row.id===id);
    setSourceContentType((row?.contentType||"auto") as AutomationSourceWatcher["contentType"]);setSourceModel(row?.contentType==="text"?"gemini-3.5-flash":row?.model||"auto");setSourceAspectRatio(row?.aspectRatio||"9:16");
    setScheduledContentType((row?.contentType||"image") as AutomationRule["contentType"]);setScheduledModel(row?.contentType==="text"?"gemini-3.5-flash":row?.model||"gpt-image-2");setScheduledPlatforms(row&&"platforms" in row?row.platforms:["Facebook"]);setScheduledAspectRatio(row?.aspectRatio||"4:5");
    setDedupeMode(row&&"mode" in row.duplicateProtection?row.duplicateProtection.mode:"standard");setSavedReferences((row?.referenceAssets||[]) as GenerationAssetReference[]);setSourceSelectedPersonaAssetIds([]);setScheduledSelectedPersonaAssetIds([]);setSourceUploadRefs([]);setScheduledUploadRefs([]);setFormRevision(value=>value+1);
    changePage(id?"edit":"create",kind,id);
  };
  const syncPage=useCallback(()=>{
    const data=dataRef.current;
    const params=new URLSearchParams(window.location.search);const mode=params.get("automation")||"list",kind=params.get("automationType")==="scheduled"?"scheduled":"sources",id=params.get("automationId")||"";
    if(mode==="edit") { const row=kind==="sources"?data.automationSourceWatchers.find(r=>r.id===id):data.automationRules.find(r=>r.id===id); if(row){setSourceContentType(row.contentType as AutomationSourceWatcher["contentType"]);setSourceModel(row.contentType==="text"?"gemini-3.5-flash":row.model);setSourceAspectRatio(row.aspectRatio);setScheduledContentType(row.contentType as AutomationRule["contentType"]);setScheduledModel(row.contentType==="text"?"gemini-3.5-flash":row.model);setScheduledAspectRatio(row.aspectRatio);if("platforms" in row)setScheduledPlatforms(row.platforms);setSavedReferences((row.referenceAssets||[]) as GenerationAssetReference[]);if("mode" in row.duplicateProtection)setDedupeMode(row.duplicateProtection.mode);} }
    setAutomationMode(kind);setSelectedId(id);setPageMode(["create","edit","detail"].includes(mode)?mode:"list");setFormRevision(value=>value+1);
  },[]);
  useEffect(()=>{syncPage();window.addEventListener("popstate",syncPage);return()=>window.removeEventListener("popstate",syncPage);},[syncPage]);
  useEffect(()=>{formHeading.current?.focus();},[pageMode,selectedId]);
  const execute=async(action:string,payload:Record<string,unknown>)=>{
    if(saving.current)return null;saving.current=true;setBusy(true);setFormError("");
    try {return await run(action,payload,action.startsWith("run")?"Automation run finished; view its results below.":"Automation updated");} finally {saving.current=false;setBusy(false);}
  };
  const refreshRef=useRef(refresh);refreshRef.current=refresh;
  const runRef=useRef(run);runRef.current=run;
  useEffect(()=>{let cancelled=false;const timer=window.setInterval(async()=>{if(saving.current||submitting.current||cancelled)return;await refreshRef.current();},8000);return()=>{cancelled=true;clearInterval(timer)};},[]);
  const automationAssetIds=data.publishQueue.filter(item=>item.status==="generating"&&(item.generationSettings?.sourceWatcherId||item.generationSettings?.automationRuleId)).map(item=>data.assets.find(asset=>asset.id===item.assetId)?.providerTaskId?item.assetId:"").filter(Boolean).join(",");
  useEffect(()=>{let busy=false;const poll=async()=>{if(busy)return;busy=true;try{for(const id of new Set(automationAssetIds.split(",").filter(Boolean)))await runRef.current("pollAsset",{id},"");}finally{busy=false;}};const timer=setInterval(poll,8000);return()=>clearInterval(timer);},[automationAssetIds]);
  const [dedupeMode, setDedupeMode] = useState<AutomationRule["duplicateProtection"]["mode"]>("standard");
  const [sourceContentType, setSourceContentType] = useState<AutomationSourceWatcher["contentType"]>("auto");
  const [sourceModel, setSourceModel] = useState("auto");
  const [sourceAspectRatio, setSourceAspectRatio] = useState("9:16");
  const [scheduledContentType, setScheduledContentType] = useState<AutomationRule["contentType"]>("image");
  const [scheduledModel, setScheduledModel] = useState("gpt-image-2");
  const [scheduledPlatforms, setScheduledPlatforms] = useState<Platform[]>(["Facebook"]);
  const [scheduledAspectRatio, setScheduledAspectRatio] = useState("4:5");
  const [sourceSelectedPersonaAssetIds, setSourceSelectedPersonaAssetIds] = useState<string[]>([]);
  const [sourceUploadRefs, setSourceUploadRefs] = useState<AssetReference[]>([]);
  const [scheduledSelectedPersonaAssetIds, setScheduledSelectedPersonaAssetIds] = useState<string[]>([]);
  const [scheduledUploadRefs, setScheduledUploadRefs] = useState<AssetReference[]>([]);
  const rules = data.automationRules || [];
  const jobs = data.automationJobs || [];
  const sourceWatchers = data.automationSourceWatchers || [];
  const sourceRuns = data.automationSourceRuns || [];
  const weekdayOptions = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const contentTypes: { value: AutomationRule["contentType"]; label: string }[] = [
    { value: "image", label: "Image" },
    { value: "short-video", label: "Short video" },
    { value: "long-video", label: "Long video" },
    { value: "text", label: "Text post" }
  ];
  const sourceModelOptions = automationModelOptions[automationKindFromContentType(sourceContentType)];
  const sourceDimensionOptions = automationDimensionOptions(sourceContentType);
  const scheduledModelOptions = automationModelOptions[automationKindFromContentType(scheduledContentType)];
  const scheduledDimensionOptions = automationDimensionOptions(scheduledContentType, scheduledPlatforms);
  const changeSourceContentType = (value: AutomationSourceWatcher["contentType"]) => {
    setSourceContentType(value);
    setSourceModel(automationDefaultModel(value));
    setSourceAspectRatio(automationDefaultAspectRatio(value));
  };
  const changeScheduledContentType = (value: AutomationRule["contentType"]) => {
    setScheduledContentType(value);
    setScheduledModel(automationDefaultModel(value));
    setScheduledAspectRatio(automationDefaultAspectRatio(value, scheduledPlatforms));
  };
  const toggleScheduledPlatform = (platform: Platform, checked: boolean) => {
    const next = checked ? Array.from(new Set([...scheduledPlatforms, platform])) : scheduledPlatforms.filter((item) => item !== platform);
    if (!next.length) return;
    setScheduledPlatforms(next);
    const allowed = automationDimensionOptions(scheduledContentType, next);
    if (allowed.length && !allowed.some((item) => item.value === scheduledAspectRatio)) setScheduledAspectRatio(allowed[0].value);
  };
  const toggleSourcePersonaAsset = (id: string, checked: boolean) => setSourceSelectedPersonaAssetIds((current) => checked ? Array.from(new Set([...current, id])) : current.filter((item) => item !== id));
  const toggleScheduledPersonaAsset = (id: string, checked: boolean) => setScheduledSelectedPersonaAssetIds((current) => checked ? Array.from(new Set([...current, id])) : current.filter((item) => item !== id));
  const updateSourceUploadRef = (role: ReferenceRole, file?: File | null) => {
    setSourceUploadRefs((current) => {
      const existing = current.find((item) => item.role === role);
      if (existing) URL.revokeObjectURL(existing.previewUrl);
      const rest = current.filter((item) => item.role !== role);
      return file?.name ? [...rest, { role, fileName: file.name, previewUrl: URL.createObjectURL(file), file }] : rest;
    });
  };
  const updateScheduledUploadRef = (role: ReferenceRole, file?: File | null) => {
    setScheduledUploadRefs((current) => {
      const existing = current.find((item) => item.role === role);
      if (existing) URL.revokeObjectURL(existing.previewUrl);
      const rest = current.filter((item) => item.role !== role);
      return file?.name ? [...rest, { role, fileName: file.name, previewUrl: URL.createObjectURL(file), file }] : rest;
    });
  };
  const buildReferenceAssets = async (selectedIds: string[], uploads: AssetReference[]) => [
    ...savedReferences,
    ...(data.personaProfile.mediaAssets || []).filter((asset) => selectedIds.includes(asset.id)).map(personaAssetToReference),
    ...await uploadAssetReferences(uploads)
  ];
  const jobStatusLabel: Record<AutomationJob["status"], string> = {
    pending: "Pending",
    "checking-duplicates": "Checking duplicates",
    "ready-for-generation": "Ready draft",
    "skipped-duplicate": "Skipped duplicate",
    failed: "Failed"
  };
  const sourceContentTypes: { value: AutomationSourceWatcher["contentType"]; label: string }[] = [
    { value: "auto", label: "Auto choose" },
    { value: "video", label: "Video" },
    { value: "image", label: "Image" },
    { value: "text", label: "Text post" }
  ];

  if(pageMode==="list" || pageMode==="detail") return <AutomationLibrary data={data} selected={pageMode==="detail"&&selected ? (automationMode==="sources"?{kind:"sources",record:selected as AutomationSourceWatcher}:{kind:"scheduled",record:selected as AutomationRule}):undefined} busy={busy} kind={automationMode} onKindChange={kind=>changePage("list",kind)} onCreate={()=>begin(automationMode)} onBack={()=>changePage("list")} onView={entry=>changePage("detail",entry.kind,entry.record.id)} onEdit={entry=>begin(entry.kind,entry.record.id)} onAction={execute}/>;
  return (
    <div className="automation-page automation-editor" ref={formHeading} tabIndex={-1}>
      <CreatorPageHeader title={pageMode==="edit"?"Edit automation":"Create automation"} art="operations"><button type="button" disabled={busy} onClick={()=>changePage(selectedId?"detail":"list",automationMode,selectedId)}><ArrowLeft size={17}/>Automations</button></CreatorPageHeader>
      {pageMode==="create"&&<AutomationTypeTabs value={automationMode} onChange={kind=>begin(kind)} disabled={busy}/>}
      {formError&&<p className="provider-error" role="alert">{formError}</p>}

      {automationMode === "sources" && (
        <div className="automation-builder-shell">
          <form key={formRevision} className="automation-builder create-generation-form" action={async (form) => {
            if(saving.current||submitting.current)return;
            submitting.current=true;setBusy(true);
            try {
            setFormError("");
            const payload: Record<string, unknown> = Object.fromEntries(form.entries());
            payload.postingDays = form.getAll("postingDays").map((item) => String(item));
            payload.postingTimes = form.getAll("postingTimes").map(String);
            Object.assign(payload, normalizeAutomationSchedule(payload));
            payload.referenceAssets = await buildReferenceAssets(sourceSelectedPersonaAssetIds, sourceUploadRefs);
            const result=await execute(sourceEditing?"updateSourceWatcher":"createSourceWatcher",{...payload,...(sourceEditing?{id:sourceEditing.id}:{})});
            if(result?.id)changePage("detail","sources",result.id);else setFormError("Could not save. Your edits are still here; please try again.");
            } catch(error) { setFormError(error instanceof Error ? error.message : "Could not save. Your edits are still here."); } finally {submitting.current=false;setBusy(false);}
          }}>
            <AutomationScheduleProvider initial={sourceEditing}>
            <section className="create-card"><div className="optional-brief-heading"><Radar size={22}/><h2>Sources to monitor</h2></div>
            <div className="modal-grid">
              <label>Automation name<input name="name" placeholder="Competitor best-post monitor" required defaultValue={sourceEditing?.name || ""} /></label>
              <div className="automation-field"><span>Ranking</span><AutomationSelect label="Ranking" name="rankingMode" defaultValue={sourceEditing?.rankingMode || "balanced"}>
                <option value="balanced">Balanced</option>
                <option value="views">Views</option>
                <option value="engagement">Engagement</option>
                <option value="recent">Recent</option>
              </AutomationSelect></div>
            </div>
            <label>Social media URLs<textarea name="sourceUrls" required placeholder={"https://www.instagram.com/example/\nhttps://www.tiktok.com/@example\nhttps://www.linkedin.com/company/example"} defaultValue={sourceEditing?.sourceUrls?.join("\n") || ""} /></label>
            <label>Minimum views<input name="minViews" type="number" min="0" defaultValue={sourceEditing?.minViews ?? "0"}/></label>
            <label>Creation instruction<textarea name="instruction" placeholder="Describe how to recreate the selected source content for your brand." defaultValue={sourceEditing?.instruction || ""}/></label>
            </section>
            <section className="create-card"><div className="optional-brief-heading"><Film size={22}/><h2>Format & settings</h2></div>
            <AutomationFormatControls contentType={sourceContentType} formats={sourceContentTypes} onTypeChange={value=>changeSourceContentType(value as AutomationSourceWatcher["contentType"])} model={sourceModel} models={sourceModelOptions} onModelChange={setSourceModel} aspectRatio={sourceAspectRatio} ratios={sourceDimensionOptions} onRatioChange={setSourceAspectRatio} duration={sourceEditing?.duration}/>
            <div className="creation-option-group"><div className="clbl"><ImageIcon size={20}/>Assets</div><CreationAssets personaAssets={data.personaProfile.mediaAssets || []} selectedIds={sourceSelectedPersonaAssetIds} uploads={sourceUploadRefs} retainedAssets={savedReferences} usePersona video={automationKindFromContentType(sourceContentType) === "video" || sourceContentType === "auto"} onClear={role=>{setSavedReferences(current=>current.filter(asset=>asset.role!==role));setSourceSelectedPersonaAssetIds(current=>current.filter(id=>!(data.personaProfile.mediaAssets||[]).some(asset=>asset.id===id&&asset.role===role)));updateSourceUploadRef(role,null);}} onSelect={(role,ids)=>{setSavedReferences(current=>current.filter(asset=>asset.role!==role));setSourceSelectedPersonaAssetIds(current=>[...current.filter(id=>!(data.personaProfile.mediaAssets||[]).some(asset=>asset.id===id&&asset.role===role)),...ids]);updateSourceUploadRef(role,null);}} onUpload={(role,file)=>{setSavedReferences(current=>current.filter(asset=>asset.role!==role));setSourceSelectedPersonaAssetIds(current=>current.filter(id=>!(data.personaProfile.mediaAssets||[]).some(asset=>asset.id===id&&asset.role===role)));updateSourceUploadRef(role,file);}}/></div>
            </section>
            <AutomationScheduleEditor/>
            <section className="create-card"><div className="optional-brief-heading"><RefreshCcw size={22}/><h2>Duplicate protection</h2></div>
            <div className="modal-grid">
              <label>Source window days<input name="sourceWindowDays" type="number" min="1" defaultValue={sourceEditing?.duplicateProtection.sourceWindowDays ?? "90"} /></label>
              <label>Topic window days<input name="topicWindowDays" type="number" min="1" defaultValue={sourceEditing?.duplicateProtection.topicWindowDays ?? "45"} /></label>
              <label>Similarity threshold<input name="similarityThreshold" type="number" min="50" max="98" defaultValue={sourceEditing?.duplicateProtection.similarityThreshold ?? "82"} /></label>
            </div>
            <p className="muted">Each run crawls the URLs, stores source results, skips duplicate sources/topics, creates content in My Contents, and uses Upload-Post only when the selected approval mode allows publishing.</p>
            </section><AutomationScheduleSummary format={sourceContentTypes.find(option=>option.value===sourceContentType)?.label || sourceContentType} model={sourceModelOptions.find(option=>option.value===sourceModel)?.label || sourceModel} aspectRatio={sourceAspectRatio} assetCount={savedReferences.length+sourceSelectedPersonaAssetIds.length+sourceUploadRefs.length}/><div className="automation-actions automation-save-actions"><button type="button" disabled={busy} onClick={()=>changePage(selectedId?"detail":"list",automationMode,selectedId)}>Cancel</button><button className="primary" disabled={busy}><Radar size={15} />{busy?"Saving…":sourceEditing?"Save automation":"Create automation"}</button></div>
          </AutomationScheduleProvider>
          </form>
        </div>
      )}

      {automationMode === "scheduled" && (
        <div className="automation-builder-shell">
          <form key={formRevision} className="automation-builder create-generation-form" action={async (form) => {
            if(saving.current||submitting.current)return;
            submitting.current=true;setBusy(true);
            try {
            setFormError("");
            const payload: Record<string, unknown> = Object.fromEntries(form.entries());
            payload.platforms = form.getAll("platforms").map((item) => String(item));
            if (!(payload.platforms as string[]).length) { setFormError("Choose at least one publishing platform."); return; }
            payload.postingDays = form.getAll("postingDays").map((item) => String(item));
            payload.postingTimes = form.getAll("postingTimes").map(String);
            Object.assign(payload, normalizeAutomationSchedule(payload));
            payload.referenceAssets = await buildReferenceAssets(scheduledSelectedPersonaAssetIds, scheduledUploadRefs);
            const result=await execute(ruleEditing?"updateAutomationRule":"createAutomationRule",{...payload,...(ruleEditing?{id:ruleEditing.id}:{})});
            if(result?.id)changePage("detail","scheduled",result.id);else setFormError("Could not save. Your edits are still here; please try again.");
            } catch(error) { setFormError(error instanceof Error ? error.message : "Could not save. Your edits are still here."); } finally {submitting.current=false;setBusy(false);}
          }}>
            <AutomationScheduleProvider initial={ruleEditing}>
            <section className="create-card"><div className="optional-brief-heading"><Sparkles size={22}/><h2>What should the agent create?</h2></div>
            <div className="modal-grid">
              <label>Automation name<input name="name" placeholder="Daily Malay loan ads" required defaultValue={ruleEditing?.name || ""} /></label>
              <div className="automation-field"><span>Goal</span><AutomationSelect label="Goal" name="goal" defaultValue={ruleEditing?.goal || "leads"}>
                <option value="leads">Leads</option>
                <option value="awareness">Awareness</option>
                <option value="engagement">Engagement</option>
                <option value="authority">Authority</option>
                <option value="sales">Sales</option>
              </AutomationSelect></div>
            </div>
            <label>Main instruction<textarea name="instruction" required placeholder="Create Malay FB ads for loan enquiries with a strong hook, compliance-safe USP, and clear CTA." defaultValue={ruleEditing?.instruction || ""} /></label>
            </section><section className="create-card"><div className="optional-brief-heading"><Film size={22}/><h2>Format & settings</h2></div>
            <div className="creation-platform-row automation-platform-row"><fieldset className="choice-buttons"><legend>Publishing platforms</legend><p className="step-helper">Choose one or more destinations for each run.</p><div>{platforms.map(platform=><button type="button" aria-pressed={scheduledPlatforms.includes(platform)} className={scheduledPlatforms.includes(platform)?"on":""} key={platform} onClick={()=>toggleScheduledPlatform(platform,!scheduledPlatforms.includes(platform))}><span className="choice-icon" aria-hidden="true"><PlatformIcon platform={platform}/></span>{platform}</button>)}</div>{scheduledPlatforms.map(platform=><input key={platform} type="hidden" name="platforms" value={platform}/>)}</fieldset></div>
            <AutomationFormatControls contentType={scheduledContentType} formats={contentTypes} onTypeChange={value=>changeScheduledContentType(value as AutomationRule["contentType"])} model={scheduledModel} models={scheduledModelOptions} onModelChange={setScheduledModel} aspectRatio={scheduledAspectRatio} ratios={scheduledDimensionOptions} onRatioChange={setScheduledAspectRatio} duration={ruleEditing?.duration}/>
            <div className="creation-option-group"><div className="clbl"><ImageIcon size={20}/>Assets</div><CreationAssets personaAssets={data.personaProfile.mediaAssets || []} selectedIds={scheduledSelectedPersonaAssetIds} uploads={scheduledUploadRefs} retainedAssets={savedReferences} usePersona video={automationKindFromContentType(scheduledContentType) === "video"} onClear={role=>{setSavedReferences(current=>current.filter(asset=>asset.role!==role));setScheduledSelectedPersonaAssetIds(current=>current.filter(id=>!(data.personaProfile.mediaAssets||[]).some(asset=>asset.id===id&&asset.role===role)));updateScheduledUploadRef(role,null);}} onSelect={(role,ids)=>{setSavedReferences(current=>current.filter(asset=>asset.role!==role));setScheduledSelectedPersonaAssetIds(current=>[...current.filter(id=>!(data.personaProfile.mediaAssets||[]).some(asset=>asset.id===id&&asset.role===role)),...ids]);updateScheduledUploadRef(role,null);}} onUpload={(role,file)=>{setSavedReferences(current=>current.filter(asset=>asset.role!==role));setScheduledSelectedPersonaAssetIds(current=>current.filter(id=>!(data.personaProfile.mediaAssets||[]).some(asset=>asset.id===id&&asset.role===role)));updateScheduledUploadRef(role,file);}}/></div>
            </section>
            <AutomationResearchEditor initial={ruleEditing}/>
            <AutomationScheduleEditor scheduled/>
            <section className="create-card"><div className="optional-brief-heading"><RefreshCcw size={22}/><h2>Duplicate protection</h2></div>
            <div className="modal-grid">
              <div className="automation-field"><span>Protection level</span><AutomationSelect label="Protection level" name="duplicateMode" value={dedupeMode} onValueChange={value => setDedupeMode(value as AutomationRule["duplicateProtection"]["mode"])}>
                <option value="off">Off</option>
                <option value="light">Light</option>
                <option value="standard">Standard</option>
                <option value="strict">Strict</option>
              </AutomationSelect></div>
              <label>Source window days<input name="sourceWindowDays" type="number" min="1" defaultValue={ruleEditing?.duplicateProtection.sourceWindowDays ?? (dedupeMode === "strict" ? 180 : 90)} /></label>
              <label>Topic window days<input name="topicWindowDays" type="number" min="1" defaultValue={ruleEditing?.duplicateProtection.topicWindowDays ?? (dedupeMode === "strict" ? 120 : 45)} /></label>
              <label>Similarity threshold<input name="similarityThreshold" type="number" min="50" max="98" defaultValue={ruleEditing?.duplicateProtection.similarityThreshold ?? (dedupeMode === "strict" ? 76 : dedupeMode === "light" ? 90 : 82)} /></label>
              <label>Retry new idea attempts<input name="maxRetries" type="number" min="0" max="5" defaultValue={ruleEditing?.duplicateProtection.maxRetries ?? (dedupeMode === "off" ? 0 : 2)} /></label>
            </div>
            <p className="muted">Duplicate checks compare source URLs, recent generated assets, publish queue entries, research titles, captions, and previous automation jobs before allowing a new draft job.</p>
            </section><AutomationScheduleSummary scheduled platforms={scheduledPlatforms} format={contentTypes.find(option=>option.value===scheduledContentType)?.label || scheduledContentType} model={scheduledModelOptions.find(option=>option.value===scheduledModel)?.label || scheduledModel} aspectRatio={scheduledAspectRatio} assetCount={savedReferences.length+scheduledSelectedPersonaAssetIds.length+scheduledUploadRefs.length}/><div className="automation-actions automation-save-actions"><button type="button" disabled={busy} onClick={()=>changePage(selectedId?"detail":"list",automationMode,selectedId)}>Cancel</button><button className="primary" disabled={busy}><Sparkles size={15} />{busy?"Saving…":ruleEditing?"Save automation":"Create automation"}</button></div>
          </AutomationScheduleProvider>
          </form>
        </div>
      )}

    </div>
  );
}

function BrandPanel({ data, run }: { data: AppData; run: (a: string, p?: Record<string, unknown>, m?: string) => Promise<void> }) {
  return <PanelCard title="Brand kit"><form className="brand-form" action={(form) => run("updateBrandKit", { brandKit: Object.fromEntries(form.entries()) }, "Brand kit saved")}><label>Primary<input name="primary" type="color" defaultValue={data.brandKit.primary} /></label><label>Secondary<input name="secondary" type="color" defaultValue={data.brandKit.secondary} /></label><label>Accent<input name="accent" type="color" defaultValue={data.brandKit.accent} /></label><label>Voice<textarea name="voice" defaultValue={data.brandKit.voice} /></label><button className="primary">Save brand kit</button></form></PanelCard>;
}

function AccountPanel({ data }: { data: AppData }) {
  return <div className="account-page"><PageIntro title="Account" eyebrow="Your workspace" description="Your signed-in identity and workspace membership." art="identity" />
    <section className="card"><h2>Account details</h2><dl className="account-details">
      <div><dt>Name</dt><dd>{data.user.name}</dd></div>
      <div><dt>Email</dt><dd>{data.user.email}</dd></div>
      <div><dt>Role</dt><dd>{data.user.role}</dd></div>
      <div><dt>Workspace</dt><dd>{data.workspace.name}</dd></div>
      <div><dt>Plan</dt><dd>{data.workspace.plan}</dd></div>
    </dl></section>
  </div>;
}

function PanelCard({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="card"><h3>{title}</h3>{children}</section>;
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return <div className="metric"><strong>{value}</strong><span>{label}</span></div>;
}

function compact(value: number) {
  return Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

function isWithinDays(date: string | undefined, days: number) {
  if (!date) return false;
  const time = new Date(date).getTime();
  if (!Number.isFinite(time)) return false;
  return Date.now() - time <= days * 24 * 60 * 60 * 1000;
}

function relativeTime(date: string | undefined) {
  if (!date) return "";
  const time = new Date(date).getTime();
  if (!Number.isFinite(time)) return "";
  const diff = Math.max(0, Date.now() - time);
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? "" : "s"} ago`;
  return new Date(date).toLocaleDateString();
}

function Score({ value }: { value: number }) {
  return <div className="score"><strong>{value}</strong><span style={{ width: `${value}%` }} /></div>;
}
