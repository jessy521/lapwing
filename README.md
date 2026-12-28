# Lapwing

**Let an AI agent work on your own computer, safely, from your phone.**

[![Laptop agent CI](https://github.com/jessy521/lapwing/actions/workflows/desktop.yml/badge.svg?branch=main)](https://github.com/jessy521/lapwing/actions/workflows/desktop.yml)
[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](LICENSE)
[![Website](https://img.shields.io/badge/website-lapwing.club-111111)](https://lapwing.club)

Lapwing connects your phone to your Mac or Windows PC. You chat, an AI agent on your computer carries out the task, and you watch it happen live on screen. It works from anywhere, not only on the same Wi-Fi.

You stay in control: you decide which folders and apps each phone can reach, and risky actions wait for your tap.

![Lapwing demo: ask from your phone, approve the command, and the file appears on your computer](docs/demo.gif)

## Why Lapwing

- **Your machine, your models.** The agent runs on your own computer. Use a local Ollama model, or your own Gemini, Groq, OpenRouter or Claude key. Use the hosted server at lapwing.club, or host the backend yourself.
- **Permissions per device.** Limit each phone or browser to the folders and apps you choose. The rules are enforced in code, not left to the model, and can only be loosened at the computer.
- **Approve before it acts.** Changing files, clicking and typing in apps, and shell commands that do more than read need your OK.
- **Watch it work, or take over.** See the screen live while the agent works, and control it yourself by touch or with a mouse and keyboard.
- **End-to-end encrypted.** Chat, commands, approvals, live video and input are encrypted between your phone and your computer, so the server can't read them. If you choose a cloud model, its provider sees what the agent sends it.
- **MCP support.** [Connect the MCP servers you already use](docs/MCP.md), with their own approval settings.

## Get started

1. Download Lapwing for your computer from [lapwing.club](https://lapwing.club/#download): Macs with Apple silicon (macOS 13 or later), or 64-bit Windows 10 and 11. The installers aren't signed yet, so the first launch shows a warning.
2. On your phone, open [lapwing.club/app](https://lapwing.club/app) and create an account. On iPhone, you can [add it to your Home Screen](https://lapwing.club/iphone/). The Android app isn't on Google Play yet.
3. On the computer, open the Lapwing panel and choose **Devices → Pair a browser…**. Scan the code from inside Lapwing on your phone, and check that the safety code matches on both.
4. [Add a model](https://lapwing.club/keys/) in the panel, then chat from your phone.

To run everything from source, see [Local development](#local-development).

## How it works

```
┌──────────────┐   WSS (chat/control)   ┌──────────────────┐   WSS   ┌──────────────────┐
│  Mobile app  │ ─────────────────────► │   App backend    │ ◄────── │  Desktop agent   │
│  (Flutter)   │ ◄───────────────────── │   (Go)           │ ──────► │  (Python)        │
│              │                        │ auth · pairing · │         │ LiteLLM · tools  │
│  live screen │ ◄──── WebRTC video ─── │ hub · LK tokens  │         │ approvals · mss  │
└──────────────┘         via LiveKit (SFU + TURN)          └─────────┴──────────────────┘
```

| Folder | What it is | Stack |
|---|---|---|
| `mobile/` | Phone app: login, pair laptop, chat, live screen, approvals | Flutter, livekit_client |
| `backend/` | App backend: auth, device pairing, WebSocket message hub, LiveKit token minting | Go, SQLite |
| `desktop/` | Desktop agent (daemon): LLM tool loop, shell/file/app tools, screen publisher | Python, LiteLLM, livekit, mss |
| `web/` | Browser client: live screen, control, chat, approvals | React, TypeScript |
| `website/` | The lapwing.club site | React, TypeScript |
| `protocol/` | Message contract shared by the apps, backend and agent (JSON Schema) | JSON Schema |
| `infra/` | docker-compose for backend + self-hosted LiveKit | Docker |
| `docs/` | Architecture, protocol, security, roadmap | Markdown |

## Local development

Run each step in its own terminal, from the repository root.

```bash
# 1. Backend
cp .env.example .env            # set DP_ADMIN_PASSWORD, DP_JWT_SECRET, LiveKit keys
make backend-run                # :8080

# 2. Mobile app
cd mobile && flutter pub get && flutter run --dart-define=API_BASE=http://<your-ip>:8080

# 3. Desktop agent (Mac; for Windows see docs/WINDOWS.md)
cd desktop && python -m venv .venv && source .venv/bin/activate
pip install -e .
lapwing setup                 # pick free LLM provider(s), store keys in Keychain
lapwing pair --server http://<your-ip>:8080   # shows a QR code; scan it in the mobile app
lapwing run

# 4. Browser client (http://localhost:5180/app; pair it from the panel: Devices → Pair a browser…)
make web-dev
```

## Status

Early and actively developed. There are agents for macOS and Windows, a Flutter phone app, and a browser client. Linux isn't supported yet. Expect rough edges; see the [roadmap](docs/ROADMAP.md) for what's done and what's next.

Read in this order: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/PROTOCOL.md](docs/PROTOCOL.md), [docs/SECURITY.md](docs/SECURITY.md), [docs/ROADMAP.md](docs/ROADMAP.md).

## Contributing and license

Changes to `main` go through a reviewed pull request: see [CONTRIBUTING.md](CONTRIBUTING.md). Report security
problems privately, as described in [the security policy](.github/SECURITY.md).

Lapwing is licensed under the [GNU AGPL v3.0](LICENSE).
