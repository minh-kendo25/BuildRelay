<div align="center">
  <img src="docs/icon.png" width="84" alt="">
  <h1>BuildRelay <img src="docs/beta.svg" alt="Beta" width="56" height="25"></h1>
  <p><strong>Ask your AI on Windows to check the iOS project on your Mac. Get the report back in the same chat.</strong></p>
  <p>English · <a href="README.vi.md">Tiếng Việt</a> · <a href="https://github.com/minh-kendo25/BuildRelay/releases/latest">Latest release</a> · <a href="https://github.com/minh-kendo25/BuildRelay/releases/latest/download/SHA256SUMS.txt">SHA-256</a></p>
  <p>
    <a href="https://github.com/minh-kendo25/BuildRelay/releases/latest/download/BuildRelay-Windows-x64.exe"><img alt="Download Windows x64 EXE" src="https://img.shields.io/badge/Windows%20x64-EXE-4966e4?style=for-the-badge"></a>
    <a href="https://github.com/minh-kendo25/BuildRelay/releases/latest/download/BuildRelay-macOS-arm64.dmg"><img alt="Download Mac Apple Silicon DMG" src="https://img.shields.io/badge/Mac%20Apple%20Silicon-DMG-168969?style=for-the-badge"></a>
    <a href="https://github.com/minh-kendo25/BuildRelay/releases/latest/download/BuildRelay-macOS-x64.dmg"><img alt="Download Mac Intel DMG" src="https://img.shields.io/badge/Mac%20Intel-DMG-526483?style=for-the-badge"></a>
  </p>
</div>

BuildRelay connects AI assistants across computers. Each machine works in its own local Git checkout. Android and iOS can share a project dashboard while keeping separate codebases.

> **Try it** — “Ask the Mac to check the latest iOS commits and report what still needs testing. Keep it read-only.”

![BuildRelay dashboard showing connected devices and project reports](docs/reports-en.png)

## Installation

- **Windows** — Run the x64 installer. Save your work and close BuildRelay before upgrading.
- **macOS** — Choose Apple Silicon for M-series Macs or Intel for older Intel Macs. Open the DMG, drag BuildRelay into Applications, then launch it from Applications.
- **Language** — Open **Cài đặt → Ngôn ngữ → English**. Each device remembers its own choice.

The Windows installer is unsigned and the Mac builds are not notarized. Your OS may show a warning. Download from [GitHub Releases](https://github.com/minh-kendo25/BuildRelay/releases) and verify the checksum before installing.

## First launch

Take the five-step tour in English or Vietnamese. It uses a simulated project, so it sends no real tasks. Copy a read-only test prompt for after setup, or ask your assistant for a walkthrough.

Review the [terms of use](docs/terms.md) on each computer before the desktop app starts syncing or receiving work. **Don’t show the tour again** hides only the walkthrough. Reopen either screen in **Settings**. Existing permissions may resume after you accept.

## Connect two machines

1. Open BuildRelay on both computers. Sign in with the same Google account or join the same room under **Settings → Devices and network** on a trusted LAN.
2. Select the same project on both machines. Link each platform to its own local folder under **Settings → AI setup**.
3. Choose **Connect Codex** on the receiving machine. Sign in to Codex locally and enable automatic reports for that project. Keep BuildRelay running and the computer awake.
4. Ask your assistant to send a read-only check via BuildRelay. The sending assistant can use MCP or the CLI to dispatch, wait for the report and acknowledge it.

**What runs automatically?** Codex can handle read-only reports in the background. Code changes and builds require approval. An iPhone debug run also requires Xcode, a connected physical device and confirmation on the Mac. [iOS setup notes](docs/mac-reliability.md)

**What gets shared?** Job descriptions, progress and reports travel through the selected workspace. Keep secrets out of those fields. AI usage counts toward your provider’s quota.

<details>
<summary>Optional · Run your own server</summary>

Skip this if you use Google or a LAN room. The default address `http://127.0.0.1:8787` works only on the server computer. Other devices need an HTTPS endpoint and the shared token. Keep that token private, since it grants read and write access to the workspace. [Setup guide in Vietnamese](README.vi.md#máy-chủ-riêng)

</details>

## Development

Use Node.js 24.

```sh
npm ci
npm start
```

| Command | Purpose |
| --- | --- |
| `npm test` | Run the test suite |
| `npm run smoke` | Exercise the Electron dashboard and local handoffs |
| `npm run win` | Package the Windows installer on Windows |
| `npm run mac` | Package for macOS on a Mac |

[Mobile dashboard](https://buildrelay-oceandev.firebaseapp.com/mobile/) · [Detailed guide in Vietnamese](README.vi.md) · [The Ocean Dev](https://theoceandev.com/)
