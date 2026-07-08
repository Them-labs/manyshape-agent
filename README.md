# @manyshape/agent

The Manyshape interface agent, as a library: it compiles a surface (vanilla or React) from a capability contract, the vendor's reference surface, and the user's intent spec — then transpiles JSX and runs the server-side half of the activation gate.

```js
import { createAgent } from "@manyshape/agent";

const agent = createAgent();            // Gemini (GEMINI_API_KEY) or Claude, else null
const surface = await agent.generate({
  contract, referenceSurface, currentSurface, intents, user,
});
```

Model provider is selected from the environment: `GEMINI_API_KEY` / `GOOGLE_API_KEY` (Gemini), else Anthropic credentials, else it returns `null`. Depends on [`@manyshape/sdk`](https://github.com/Them-labs/manyshape-sdk) for the gate primitives.

Part of [Manyshape](https://github.com/Them-labs/manyshape). License: [MIT](LICENSE).
