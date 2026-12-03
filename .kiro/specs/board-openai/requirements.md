# Board agent on OpenAI: requirements

The product owner asked (2026-12-03) for the board's agent to run on OpenAI's GPT-6 Luna, with a model picker and a
setting where they put their own OpenAI key. The free OpenRouter models stay as they are for everything else.

Source for the model: OpenAI's model page for GPT-6 Luna ([docs](https://developers.openai.com/api/docs/models/gpt-6-luna)),
read 2026-12-03. Model id `gpt-6-luna`; text and image in, text out; Chat Completions and Responses; function calling
in Chat Completions only with `reasoning_effort` set to `none`; $0.10 in and $0.50 out per million tokens.

### R1. Models

1. The board's agent can run on **Free models** (the server's OpenRouter list, as today) or on an **OpenAI model**.
2. The OpenAI models offered are the server's `OPENAI_MODELS` list. Its default is `gpt-6-luna` only, labelled
   "GPT-6 Luna". A host may add other OpenAI ids to the list; an id not on the list is refused (`model_not_allowed`).
3. GPT-6 Luna is the model picked when the person first chooses OpenAI.

### R2. Picking the model

1. The studio's Settings has an **AI** tab with a model picker: Free models, then each OpenAI model.
2. The board's agent panel shows the same picker under its title; changing either changes both.
3. The choice is kept on this device (local storage) and holds across reloads. It is never written into a figure,
   a board or a file.

### R3. The OpenAI key

1. The AI tab has a password field for the person's OpenAI key, with Save and Remove. After Save the field shows
   only the last four characters (`sk-…abcd`).
2. The key is kept on this device only (local storage, apart from every other setting). It is never written into a
   figure, a board, a file, a log or an error.
3. The browser sends the key to our server in the `x-openai-key` header of the board's request, and nowhere else. The
   server sends it only in the `Authorization` header of its OpenAI call and keeps no copy.
4. A host may set `OPENAI_API_KEY` in `packages/server/.env` instead. The person's key wins when both are there.
5. With OpenAI picked and no key anywhere, the agent answers `key_missing`: "Add your OpenAI key in Settings → AI."
   A key OpenAI refuses (401, 403) is `key_invalid`: "OpenAI did not accept the key." Neither message holds the key.

### R4. The server

1. `POST /v1/board/ask` and `POST /v1/teach` take an optional `model: { provider: "openai", id }`. Without it, the free
   models answer, as today. The studio sends it on both when GPT-6 Luna is the choice.
2. An OpenAI call goes to `https://api.openai.com/v1/chat/completions`, streamed, with the board's tools, the picture
   when there is one, and `reasoning_effort: "none"` when tools are sent (R0 source). No temperature is sent.
   The studio's Thinking control sends `reasoning` (`none`, `low`, `medium`, `high`, `xhigh`, `max`). `none` is the
   default and stays on Chat Completions. Any other level with tools uses `POST /v1/responses`, because Chat
   Completions refuses function tools unless the effort is `none`.
3. The rate limit and the daily model-call cap count OpenAI calls the same as free ones.
4. `GET /v1/health` lists the OpenAI models and whether the server has its own key, never the key.
5. A preflight allows the `x-openai-key` header.

### R5. Tests and checks

1. Server tests with a fake network: the request body and headers, the key only in `Authorization`, no key in any
   log line or error, `key_missing`, `key_invalid`, `model_not_allowed`, the free path unchanged.
2. Studio and board tests: the picker in Settings and in the panel stay in step; the choice and the key are kept and
   removed; the key goes only in the header; a save of the figure or board holds no key.
3. A run in Chrome with a wrong key shows `key_invalid` in the panel.
