# Board agent on OpenAI: design

## Parts

| Part | File | Job |
|---|---|---|
| Settings | `packages/server/src/env.ts` | `OPENAI_MODELS` (default `gpt-6-luna`), `OPENAI_API_KEY` behind `secrets.openai()`; no `:free` rule for this list |
| Provider | `packages/server/src/providers/openai.ts` | One OpenAI model as a `ModelOpener`, reusing the chat-completions wire format and the stream parser |
| Board route | `packages/server/src/jobs/board.ts` | Reads `model`, picks the key (header, then server), builds a one-model client, meters it. `/v1/teach` uses the same reader |
| Health | `packages/server/src/jobs/health.ts` | `openai: { models, keySet }` |
| CORS | `packages/server/src/http/cors.ts` | Preflight allows `x-openai-key` |
| Transport | `packages/board/src/web/agent-http.ts` | `httpAgentTransport(server, fetch, extra)`: `extra()` gives headers and body fields for each request |
| Panel | `packages/board/src/web/ui/agent-panel.ts` | An optional picker (`AgentPicker`): a `<select>` under the title, and `setPicker` |
| AI choice | `apps/studio/src/ai-choice.ts` | The choice and the key on this device; `onChange`; the transport's `extra` |
| AI tab | `apps/studio/src/modes/app.ts` | An extra tab in the settings sheet, drawn by the studio |
| Board link | `apps/studio/src/board-agent.ts` | Connects the board when the server answers and the choice can run |

## The request

```text
POST /v1/board/ask
x-openai-key: sk-…            (only when OpenAI is picked and the person saved a key)
{ …the board request…, "model": { "provider": "openai", "id": "gpt-6-luna" } }
```

The server's steps: check `model` (an object with `provider: "openai"` and an `id` on `OPENAI_MODELS`, else
`bad_request` or `model_not_allowed`); key = header, else `secrets.openai()`, else `key_missing`; client =
`FallbackClient({ textModels: [id], visionModels: [id], open: openAiOpener({ apiKey: () => key }) })`; then the same
`boardTurn` as the free path, through `meteredClient`. The key lives only in that closure for the call.

## The OpenAI wire body

The OpenRouter body (`requestBody`) with two changes, chosen by an options argument: no `temperature`, and
`reasoning_effort: "none"` when there are tools. The stream is the same chat-completions SSE, read by `chatEvents`.
`providerError` gains the key case: 401 and 403 from OpenAI become `key_invalid`.

## The key on the device

`localStorage['incantly.openai-key']`, apart from the settings registry, so no settings snapshot, file directive or
figure save can hold it. The choice is `localStorage['incantly.ai-model']`: `free` or `openai:<id>`. Both read and
written only in `ai-choice.ts`. Without storage (a private window) both live in memory for the page.

Risk: any script running on the studio's page can read local storage, so the key is as safe as the page. The studio
runs no code from figures or files (product principle), and the key is the person's own, with their own spend.

## Rule change

`no-ai-credit` flagged the word "openai" anywhere. OpenAI is now a provider we call, so the rule flags it only in a
credit phrase ("built with OpenAI"); the other names keep the bare-word check.
