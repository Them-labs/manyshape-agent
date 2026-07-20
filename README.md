<p align="center">
  <img src="assets/manyshape-logo.png" alt="Manyshape" width="340">
</p>

# @manyshape/agent

**The interface agent, as a library.** Give it a capability contract, the vendor's reference surface, and a user's intent ("make my inbox a task board"), and it returns a ready-to-run surface — vanilla or React. It writes the code, transpiles any JSX, and runs the server-side half of the activation gate so what comes back is already safe to mount.

You'd use this to build your own runtime or to generate surfaces in a batch/offline job. If you just want the bubble or a hosted runtime, you don't need this directly.

## Install

```sh
npm install @manyshape/agent
```

Depends on [@manyshape/sdk](https://github.com/Them-labs/manyshape-sdk) for the gate primitives.

## Quick start

```js
import { createAgent } from "@manyshape/agent";

const agent = createAgent();   // reads API keys from the environment; null if none
if (!agent) throw new Error("No model credentials — set GEMINI_API_KEY or ANTHROPIC_API_KEY");

const surface = await agent.generate({
  contract,           // the app's capability contract
  referenceSurface,   // the vendor's default surface (the agent learns the app's shape from it)
  currentSurface,     // what the user is looking at now (optional — for iterative edits)
  intents,            // array of user intent strings
  user,               // user id (for context)
  framework: "react", // "react" | "vanilla" — optional; omit to let the agent choose
});
// → a finalized surface string: header + code, JSX already transpiled, gate-checked.
```

## API reference

| Export | Signature | What it does |
| --- | --- | --- |
| `createAgent` | `(env = process.env) => { model, generate } \| null` | Picks a model provider from the environment (below). Returns `null` when no credentials are set — check for it. |
| `agent.generate` | `({ contract, referenceSurface, currentSurface, intents, user, framework }) => Promise<string>` | Compiles a surface. `framework` forces vanilla/React; omit to let the model decide. Return value is already finalized. |
| `finalizeSurface` | `(source) => string` | Transpile JSX (if `framework: react`) and run the static gate on a hand-written or cached surface. Use it on canned surfaces so they're served in the same shape as generated ones. |
| `SYSTEM` | `string` | The system prompt, exported so you can inspect or extend it. |

## Model providers

`createAgent` selects a provider from environment variables, in order:

1. `GEMINI_API_KEY` or `GOOGLE_API_KEY` → Google Gemini
2. Anthropic credentials (`ANTHROPIC_API_KEY`) → Claude
3. Neither → returns `null` (host should fall back to canned surfaces)

## How it fits

- The gate primitives and contract validation come from [@manyshape/sdk](https://github.com/Them-labs/manyshape-sdk).
- The API generated surfaces run against is [@manyshape/surface-sdk](https://github.com/Them-labs/manyshape-surface-sdk).
- A complete runtime wiring this agent to the sandbox and gate is in [manyshape-examples](https://github.com/Them-labs/manyshape-examples).

MIT · [Them Labs, Inc.](https://github.com/Them-labs)
