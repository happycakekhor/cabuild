import { getProviderApiKey } from "@/lib/apiKeyOverrides";
import { CREATE_MEDIA_MODELS, type CreateModel, type CreateModelCatalog } from "@/lib/create-models";

export class CreateModelError extends Error {
  constructor(public code: string, message: string, public status = 503) { super(message); }
}

export function providerError(code: number | string): CreateModelError {
  const number = Number(code);
  if (number === 401 || number === 403) return new CreateModelError("provider_auth", "The AI provider connection needs attention. Ask an administrator to check the Kie API key.");
  if (number === 402) return new CreateModelError("provider_balance", "The AI provider has insufficient credits. Add provider credits or enter your caption and hashtags yourself.");
  if (number === 410 || number === 404) return new CreateModelError("model_unavailable", "This model is no longer available. Refresh the models and choose another.", 409);
  if (number === 429) return new CreateModelError("provider_busy", "The AI provider is busy. Wait a moment and try again.", 429);
  return new CreateModelError("provider_error", "The AI provider could not complete the request. Try again or enter your caption and hashtags yourself.", 502);
}

async function catalogJson(url: string, options: RequestInit = {}) {
  const response = await fetch(url, { ...options, cache: "no-store", signal: AbortSignal.timeout(12_000) });
  if (!response.ok) throw providerError(response.status);
  const body = await response.json();
  if (body.error || (body.code !== undefined && Number(body.code) !== 200)) throw providerError(body.code || 502);
  return body;
}

function active(row: Record<string, unknown>) {
  return row.available !== false && row.enabled !== false && !/retired|deprecated|disabled|unavailable|coming.?soon/i.test(String(row.status || "") + " " + String(row.groupName || ""));
}

export async function availableWritingModels(apiKey: string): Promise<CreateModel[]> {
  const body = await catalogJson("https://api.kie.ai/openai/v1/models", { headers: { Authorization: `Bearer ${apiKey}` } });
  if (!Array.isArray(body.data)) throw new Error("Invalid writing catalog");
  const ids = new Set<string>();
  for (const row of body.data) {
    if (!row || typeof row !== "object" || !active(row) || typeof row.id !== "string") continue;
    // Only Responses-compatible GPT families; image, audio and legacy chat-only models are not compatible.
    const id = row.id.replace(/^gpt-(\d+)-(\d+)-/, "gpt-$1.$2-");
    if (/^gpt-\d+(?:\.\d+)?-(?:sol|terra|astra|luna)$/.test(id)) ids.add(id);
  }
  return [...ids].sort((a, b) => a === "gpt-6.1-sol" ? -1 : b === "gpt-6.1-sol" ? 1 : a.localeCompare(b, undefined, { numeric: true }))
    .map(id => ({ id, label: id.replace(/^gpt-/, "GPT ").replace(/-(\w)/g, (_, c: string) => ` ${c.toUpperCase()}`) }));
}

async function availableMediaModels() {
  const slugs = new Set<string>();
  // Kie's public, read-only catalog is paginated and caps pageSize at 100.
  for (let page = 1; page <= 10; page++) {
    const body = await catalogJson("https://api.kie.ai/api/v1/playground/pagePlaygroundGroup", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pageNum: page, pageSize: 100, groupName: "", tasks: [], provider: [] }),
    });
    const rows = body.data?.records;
    if (!Array.isArray(rows)) throw new Error("Invalid media catalog");
    for (const row of rows) if (row && active(row) && Number(row.count) > 0 && typeof row.path === "string") slugs.add(row.path.replace(/^\/+/, ""));
    if (page >= Number(body.data.pages) || rows.length < 100) return slugs;
  }
  throw new Error("Incomplete media catalog");
}

export async function getCreateModelCatalog(): Promise<CreateModelCatalog> {
  const result: CreateModelCatalog = { models: { video: [], image: [], text: [] }, errors: {}, checkedAt: new Date().toISOString() };
  const key = await getProviderApiKey("kie");
  if (!key) {
    const message = "Connect Kie in provider settings to use AI generation. You can still enter a text post yourself.";
    result.errors = { video: message, image: message, text: message };
    return result;
  }
  const [media, writing] = await Promise.allSettled([availableMediaModels(), availableWritingModels(key)]);
  if (media.status === "fulfilled") {
    for (const kind of ["video", "image"] as const) result.models[kind] = CREATE_MEDIA_MODELS[kind].filter(model => media.value.has(model.slug)).map(({ id, label }) => ({ id, label }));
  } else result.errors.video = result.errors.image = "Could not check image and video models. Refresh models to try again.";
  if (writing.status === "fulfilled") result.models.text = writing.value;
  else result.errors.text = writing.reason instanceof CreateModelError ? writing.reason.message : "Could not check writing models. Refresh models to try again, or use User input.";
  for (const kind of ["video", "image", "text"] as const) if (!result.models[kind].length && !result.errors[kind]) result.errors[kind] = `No supported ${kind} models are available. Try refreshing later.`;
  return result;
}

export function selectAvailableModel(catalog: CreateModelCatalog, kind: "video" | "image" | "text", requested: unknown) {
  const list = catalog.models[kind];
  if (!list.length) throw new CreateModelError("catalog_unavailable", catalog.errors[kind] || "No models are available. Refresh models and try again.");
  if (requested !== undefined && requested !== "" && !list.some(model => model.id === requested)) throw new CreateModelError("model_unavailable", "The selected model is unavailable. Refresh models and choose another.", 409);
  return typeof requested === "string" && requested ? requested : list[0].id;
}
