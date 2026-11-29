import { getProviderApiKey } from "@/lib/apiKeyOverrides";
import { CreateModelError, providerError } from "@/lib/providers/kie-catalog";

type WritingResponse = {
  code?: number; error?: unknown; status?: string;
  output?: Array<{ content?: Array<{ type?: string; text?: string }> }>;
};

export async function generateWritingJson(instruction: string, model: string) {
  const key = await getProviderApiKey("kie");
  if (!key) throw providerError(401);
  try {
    const response = await fetch("https://api.kie.ai/codex/v1/responses", {
      method: "POST", signal: AbortSignal.timeout(90_000),
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, stream: false, input: [{ role: "user", content: [{ type: "input_text", text: instruction }] }] }),
    });
    if (!response.ok) throw providerError(response.status);
    const raw = await response.text();
    let parsed: WritingResponse;
    if (response.headers.get("content-type")?.includes("text/event-stream") || raw.trimStart().startsWith("event:")) {
      // Some compatible providers return SSE even with stream:false. Require a completed response.
      let completed: WritingResponse | undefined;
      for (const line of raw.split(/\r?\n/)) {
        if (!line.startsWith("data:") || line.slice(5).trim() === "[DONE]") continue;
        const event = JSON.parse(line.slice(5));
        if (event.type === "error" || event.type === "response.failed" || event.error || event.code) throw providerError(event.code || 502);
        if (event.type === "response.completed") completed = event.response;
      }
      if (!completed) throw providerError(502);
      parsed = completed;
    } else parsed = JSON.parse(raw);
    if (parsed.error || (parsed.code !== undefined && Number(parsed.code) !== 200)) throw providerError(parsed.code || 502);
    if (parsed.status && parsed.status !== "completed") throw providerError(502);
    const content = (Array.isArray(parsed.output) ? parsed.output : []).flatMap(item => Array.isArray(item.content) ? item.content : []).filter(item => item.type === "output_text").map(item => item.text || "").join("");
    const cleaned = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    const copy = JSON.parse(cleaned) as Record<string, unknown>;
    if (!copy || typeof copy !== "object" || Array.isArray(copy)) throw providerError(502);
    return copy;
  } catch (error) {
    if (error instanceof CreateModelError) throw error;
    if (error instanceof Error && /Timeout|Abort/.test(error.name)) throw new CreateModelError("provider_timeout", "Writing generation timed out. Your inputs are kept; try again or use User input.", 504);
    throw providerError(502);
  }
}

export async function generatePublishingCopy(instruction: string, model: string) {
  return await generateWritingJson(instruction, model) as { caption?: unknown; hashtags?: unknown };
}
