# Lapwing

**Your own computer, from any browser: remote desktop with an AI agent built in.**

[![Laptop agent CI](https://github.com/jessy521/lapwing/actions/workflows/desktop.yml/badge.svg?branch=main)](https://github.com/jessy521/lapwing/actions/workflows/desktop.yml)
[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](LICENSE)
[![Website](https://img.shields.io/badge/website-lapwing.club-111111)](https://lapwing.club)

Open [lapwing.club](https://lapwing.club/app) on any phone, tablet or computer, sign in, and your own Mac or Windows PC is there. See its screen and control it, or tell the AI agent on it what you need and watch it happen. It works from anywhere, not only on the same Wi-Fi, and there is no app to install on the device in your hand.

You stay in control: you decide which folders and apps each browser can reach, and risky actions wait for your tap.

![Lapwing demo: ask from your phone, approve the command, and the file appears on your computer](docs/demo.gif)

## Why Lapwing

- **Your machine, your models.** The agent runs on your own computer. Use a local Ollama model, or your own Gemini, Groq, OpenRouter or Claude key. Use the hosted server at lapwing.club, or host the backend yourself.
- **Permissions per device.** Limit each browser to the folders and apps you choose. The rules are enforced in code, not left to the model, and can only be loosened at the computer.
- **Approve before it acts.** Changing files, clicking and typing in apps, and shell commands that do more than read need your OK.
- **Watch it work, or take over.** See the screen live while the agent works, and control it yourself by touch or with a mouse and keyboard.
- **End-to-end encrypted.** Chat, commands, approvals, live video and input are encrypted between your browser and your computer, so the server can't read them. If you choose a cloud model, its provider sees what the agent sends it.
- **MCP support.** [Connect the MCP servers you already use](docs/MCP.md), with their own approval settings.

## Get started

1. Download Lapwing for your computer from [lapwing.club](https://lapwing.club/#download): Macs with Apple silicon (macOS 13 or later), or 64-bit Windows 10 and 11. The installers aren't signed yet, so the first launch shows a warning.
2. On your phone or any other computer, open [lapwing.club/app](https://lapwing.club/app) and create an account. On a phone, you can [add it to your Home Screen](https://lapwing.club/iphone/).
3. On the computer, open the Lapwing panel and choose **Devices → Pair a browser…**. In that browser, choose **Pair a computer**, type the 8 digits shown and click **Allow** on the computer (or scan the QR code, or open the link). You do this once per browser.
4. [Add a model](https://lapwing.club/keys/) in the panel if you want the AI agent.

To run everything from source, see [Local development](#local-development).

## How it works

```
┌──────────────┐   WSS (chat/control)   ┌──────────────────┐   WSS   ┌──────────────────┐
│   Browser    │ ─────────────────────► │   App backend    │ ◄────── │  Desktop agent   │
│   (React)    │ ◄───────────────────── │   (Go)           │ ──────► │  (Python)        │
│              │                        │ auth · pairing · │         │ LiteLLM · tools  │
│  live screen │ ◄──── WebRTC video ─── │ hub · LK tokens  │         │ approvals · mss  │
└──────────────┘         via LiveKit (SFU + TURN)          └─────────┴──────────────────┘
```

| Folder | What it is | Stack |
|---|---|---|
| `backend/` | App backend: auth, device pairing, WebSocket message hub, LiveKit token minting | Go, SQLite |
| `desktop/` | Desktop agent (daemon): LLM tool loop, shell/file/app tools, screen publisher | Python, LiteLLM, livekit, mss |
| `web/` | The product people use: sign in, computers, live screen, control, chat, approvals, files | React, TypeScript |
| `website/` | The lapwing.club site | React, TypeScript |
| `mobile/` | Earlier phone app, not released or promoted; the browser client replaces it | Flutter, livekit_client |
| `protocol/` | Message contract shared by the apps, backend and agent (JSON Schema) | JSON Schema |
| `infra/` | docker-compose for backend + self-hosted LiveKit | Docker |
| `docs/` | Architecture, protocol, security, roadmap | Markdown |

## Local development

Run each step in its own terminal, from the repository root.

```bash
# 1. Backend
cp .env.example .env            # set DP_ADMIN_PASSWORD, DP_JWT_SECRET, LiveKit keys
make backend-run                # :8080

# 2. Browser client (http://localhost:5180/app)
make web-dev

# 3. Desktop agent (Mac; for Windows see docs/WINDOWS.md)
cd desktop && python -m venv .venv && source .venv/bin/activate
pip install -e .
lapwing setup                 # pick free LLM provider(s), store keys in Keychain
lapwing pair --server http://<your-ip>:8080   # shows a link; open it in the browser to pair
lapwing run
```

## Status

Early and actively developed. There are agents for macOS and Windows, and a browser client for everything else. Linux isn't supported yet. Expect rough edges; see the [roadmap](docs/ROADMAP.md) for what's done and what's next.

Read in this order: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/PROTOCOL.md](docs/PROTOCOL.md), [docs/SECURITY.md](docs/SECURITY.md), [docs/ROADMAP.md](docs/ROADMAP.md).

## Contributing and license

Changes to `main` go through a reviewed pull request: see [CONTRIBUTING.md](CONTRIBUTING.md). Report security
problems privately, as described in [the security policy](.github/SECURITY.md).

Lapwing is licensed under the [GNU AGPL v3.0](LICENSE).
