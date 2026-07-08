// The interface agent, as a library. Every client (standalone runtime, chat
// SDK, browser extension) goes through the platform, and the platform goes
// through this: prompt from contract + reference + intent spec, generate,
// transpile JSX if needed, run the server-side half of the gate.

import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenAI } from "@google/genai";
import esbuild from "esbuild";
import { parseSurfaceHeader, staticPolicyScan } from "@manyshape/sdk";

export const SYSTEM = `You are the interface agent inside the Manyshape runtime - you compile personal interfaces ("surfaces") for applications from three inputs: the app's capability contract, the vendor's reference surface source, and the user's intent spec.

A surface is a single self-contained HTML fragment file with this exact shape:

<!--surface
name: <short-kebab-name>
caps: <comma-separated capability ids this surface calls>
framework: <vanilla | react>
intent: <one-line restatement of the user's cumulative intent>
-->
<style>…</style>
<markup…>
<script…>…</script>

Two frameworks are supported; pick per surface:
- vanilla (default): plain DOM in a normal <script>. Best for simple lists and layouts.
- react: declare framework: react. Write JSX in <script type="text/jsx"> (it is transpiled before activation). window.React and window.ReactDOM are provided (React API via Preact compat) - do NOT import or load them. Mount with ReactDOM.render(<App />, document.getElementById("root")) into your own <div id="root"></div>. A hook const [data, refresh] = useCap(capId, argsObject) is provided for reads; call refresh() after mutations. Prefer react when the user asks for React or when the UI is stateful/complex (filters, tabs, optimistic updates).

Hard rules - the activation gate statically rejects violations:
- The ONLY I/O is the injected \`facet\` API: \`await facet.cap('<capId>', argsObject)\` returns the capability's output. Never use fetch, XMLHttpRequest, WebSocket, EventSource, navigator.sendBeacon, import(), or external URLs (no <img src=http…>, no CDN scripts, no web fonts).
- Only call capabilities you declared in the header \`caps:\` line, and only ones that exist in the contract.
- Helpers available: \`facet.timeAgo(iso)\` → "3h" / "2d"; \`facet.user\` → current user id.
- Style with the CSS custom properties injected from the contract's design tokens (every key in the contract's tokens object is available as var(--<key>)). Keep the vendor's visual language.
- No DOM injection of unescaped data: in vanilla set user-visible strings with textContent, never innerHTML interpolation. In react, JSX text interpolation is fine; never use dangerouslySetInnerHTML.
- The surface must render immediately and make its first capability call on load (the conformance gate times out after 8s).

Craft guidance: REMIX the reference surface rather than starting from nothing - keep its idioms (render function, button wiring, empty states). Honor the user's ENTIRE intent history (the intent spec), not just the last utterance; the latest utterance refines or overrides earlier ones only where they conflict. Interpret intent generously but don't invent features that weren't asked for.

Respond with ONLY the surface file, starting with <!--surface and nothing after the closing </script>. No prose, no markdown fences.`;

// Post-generation finishing: extract the surface, transpile JSX for react
// surfaces, and run the server-side half of the gate.
export function finalizeSurface(text) {
  const start = text.indexOf("<!--surface");
  if (start === -1) throw new Error("agent did not return a surface");
  let surface = text.slice(start).trim();
  const end = surface.lastIndexOf("</script>");
  if (end !== -1) surface = surface.slice(0, end + "</script>".length);

  const meta = parseSurfaceHeader(surface);
  if (!meta) throw new Error("surface has no valid header");

  if (meta.framework === "react") {
    surface = surface.replace(/<script[^>]*>([\s\S]*?)<\/script>/g, (_m, code) => {
      const out = esbuild.transformSync(code, { loader: "jsx", target: "es2018" }).code;
      return `<script>\n${out}</script>`;
    });
  }

  const violations = staticPolicyScan(surface);
  if (violations.length) throw new Error(`policy no-ambient-network: ${violations.join(", ")}`);
  return surface;
}

/**
 * createAgent(env) -> { model, generate } | null when no credentials.
 * generate({ contract, referenceSurface, currentSurface, intents, user })
 * resolves to a finalized surface or throws.
 */
export function createAgent(env = process.env) {
  const geminiKey = env.GEMINI_API_KEY || env.GOOGLE_API_KEY;
  const geminiModel = env.GEMINI_MODEL || "gemini-2.5-pro";
  const gemini = geminiKey ? new GoogleGenAI({ apiKey: geminiKey }) : null;

  let anthropic = null;
  if (!gemini) {
    try { anthropic = new Anthropic(); } catch { /* no credentials */ }
  }
  if (!gemini && !anthropic) return null;

  const model = gemini ? geminiModel : "claude-opus-4-8";

  async function generateText(prompt) {
    if (gemini) {
      const resp = await gemini.models.generateContent({
        model: geminiModel,
        contents: prompt,
        config: { systemInstruction: SYSTEM, maxOutputTokens: 32000 },
      });
      return resp.text ?? "";
    }
    const stream = anthropic.messages.stream({
      model: "claude-opus-4-8",
      max_tokens: 32000,
      thinking: { type: "adaptive" },
      system: SYSTEM,
      messages: [{ role: "user", content: prompt }],
    });
    const message = await stream.finalMessage();
    return message.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  }

  return {
    model,
    async generate({ contract, referenceSurface, currentSurface, intents, user, framework }) {
      const fw = framework === "react" || framework === "vanilla" ? framework : null;
      const prompt = [
        `## Capability contract (JSON)\n${JSON.stringify(contract, null, 2)}`,
        `## Vendor reference surface (source to remix)\n${referenceSurface}`,
        currentSurface ? `## Currently active surface\n${currentSurface}` : null,
        `## Intent spec for user "${user ?? "anonymous"}" (chronological - cumulative)\n${intents.map((s, i) => `${i + 1}. ${s}`).join("\n")}`,
        fw ? `## Required framework\nBuild this surface with \`framework: ${fw}\` in the header - use ${fw === "react" ? "React (JSX in <script type=\"text/jsx\">, window.React/ReactDOM, the useCap hook)" : "plain DOM in a normal <script>, no framework"}.` : null,
        `Compile the surface that satisfies the full intent spec.`,
      ].filter(Boolean).join("\n\n");

      return finalizeSurface(await generateText(prompt));
    },
  };
}
