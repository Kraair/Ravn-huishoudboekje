# Huishoudboekje

**English** · [Nederlands](README.nl.md)

A private household budget app for Windows, macOS, Linux and Chromebook. Budget, monthly overview, bank statement import, savings goals and debts, with a clear dashboard. Available in English and Dutch.

**Everything stays on your own computer.** The app does not connect to the internet: no account, no tracking, no bank connection.

## Screenshots

| Dashboard | Dark theme |
|---|---|
| ![Dashboard](docs/screenshots/en/03-dashboard.png) | ![Dark theme](docs/screenshots/en/12-dark.png) |
| **Fixed costs, pots and contracts** | **Bank statement import** |
| ![Fixed costs](docs/screenshots/en/06-fixed-costs.png) | ![Import](docs/screenshots/en/09-import.png) |
| **Accounts and cost sharing** | **Net worth** |
| ![Accounts](docs/screenshots/en/10-accounts.png) | ![Net worth](docs/screenshots/en/08-net-worth.png) |
| **Budget** | **Goals** |
| ![Budget](docs/screenshots/en/05-budget.png) | ![Goals](docs/screenshots/en/07-goals.png) |
| **First start** | **Mobile** |
| ![Welcome](docs/screenshots/en/01-welcome.png) | ![Mobile](docs/screenshots/en/13-mobile.png) |

All amounts in the screenshots are sample data.

## Features

- **Setup guide on first start**: a few steps through people, income, housing, fixed costs and savings. Afterwards your budget is ready, including each person's contribution to a joint account. You can run it again from Settings.
- **Dashboard**: income, expenses, savings and what is left, per month or per year, next to the budget. Also where the money goes, the biggest expenses and categories over budget.
- **Budget**: items per category. Amounts per week, month, quarter, half year or year are converted to a monthly amount.
- **Monthly and yearly overview**: enter actual amounts or copy them from the budget, and export the year as CSV.
- **People and accounts**: for example a joint account plus an account each, with an overview of all accounts together.
- **Bank statement import**: CSV/TXT exports from Dutch banks (ING, Rabobank, ABN AMRO, SNS/ASN/RegioBank, bunq, Knab, Triodos) and most English-language exports. Well-known shops and companies are categorised automatically, and the app remembers your own choices as rules. Duplicate transactions are skipped.
- **Recurring payments detected automatically**: when importing, recurring payments are suggested as new budget items, or as an update of the day and amount of an existing item.
- **Sharing joint costs**: calculates how much everyone pays into the joint account (in proportion to income, equally or by fixed percentages) and updates the budgets.
- **Fixed costs**: a calendar with payment days, what still has to be paid this month, and pots that carry over what is left to the next month.
- **Subscriptions and contracts**: end date and notice period, with a heads-up on the dashboard when it is time to cancel or switch.
- **Net worth**: accounts, savings, investments, home and mortgage per month, with a chart of your net worth.
- **Split, search and filter transactions**: divide one receipt over several items.
- **Annual report**: a yearly overview to print or save as PDF, including items that may be useful for your tax return.
- **Savings goals**: target and date, with how much you need per month. Optionally linked to a savings item.
- **Debts and loans**: balance, interest and payments, with the date you will be debt-free.
- **Backups**: automatically to a folder of your choice, such as Google Drive, OneDrive, Dropbox, iCloud or a NAS. Optionally encrypted with a password (AES-256).
- **Light and dark theme**, also works on small screens. Print or save any page as PDF.
- **English and Dutch**: the app follows your computer's language; you can switch in Settings.

## Installing

Download the installer for your computer from [Releases](../../releases):

| Computer | File | How to install |
|---|---|---|
| **Mac** | `…-mac-universal.dmg` | Open the .dmg and drag Huishoudboekje to Applications. The first time, macOS blocks the app because it is not registered with Apple: go to System Settings → Privacy & Security and click "Open Anyway". |
| **Windows** | `…-win-x64.exe` (or `-arm64` for Windows on ARM) | Double-click it. If Windows warns you, choose "More info" → "Run anyway". |
| **Chromebook** | `…-linux-amd64.deb` (Intel/AMD) or `…-linux-arm64.deb` (MediaTek/Snapdragon) | Turn on Linux once: Settings → About ChromeOS → Developers → Linux development environment. Download the .deb, double-click it in Files and choose Install. The app then appears among your other apps. |
| **Linux** | `.deb` or `.AppImage` | .deb: double-click it or run `sudo apt install ./file.deb`. AppImage: make it executable and start it. |

Not sure which processor your Chromebook has? Open `chrome://system` in Chrome and look at `cpuinfo`: if it says Intel or AMD, choose amd64; otherwise arm64.

On first start a short setup guide helps you set up people, accounts, income, fixed costs and backups.

## Privacy and backups

- Your data is stored in a SQLite database in your user folder:
  - Windows: `%APPDATA%\Huishoudboekje`
  - macOS: `~/Library/Application Support/Huishoudboekje`
  - Linux: `~/.config/Huishoudboekje`
- The app runs a small server that is only reachable from your own computer (127.0.0.1, with a random port and an access token). All other network connections are blocked.
- Backups are made when you close the app and at least once a day. For cloud storage, choose the folder of your Google Drive, OneDrive, Dropbox or iCloud app. That software takes care of syncing; the app itself never talks to the internet.
- Encrypted backups can only be restored on another computer with the password. If you lose it, nobody can open the backup, not even us.

## Docker

Prefer a container, for example on a home server or in a Chromebook's Linux environment? Run the browser version with database:

```bash
docker compose up -d --build
```

Then open http://localhost:8765 in your browser. Your data is stored in the Docker volume `huishoudboekje-data`. For backups to a folder on your computer, NAS or Google Drive, uncomment the `/backups` volume in `docker-compose.yml` and choose `/backups` as the backup folder in the app.

## Building it yourself

You need [Node.js](https://nodejs.org) 22.5 or newer.

```bash
npm install
npm start              # start the app
npm run dist           # build an installer for the system you are on
npm run server         # only the server, then open http://127.0.0.1:8765
npm run check-locales  # check that all translations are complete
```

Installers for all systems are built automatically by GitHub Actions when you push a version tag:

```bash
git tag v1.0.0 && git push --tags
```

`public/index.html` also works on its own in a browser, without installing anything. The data is then kept in the browser's storage.

## Project layout

| Path | What it is |
|---|---|
| `public/index.html` | Page shell |
| `public/js/` | The app: `core.js` (state, storage, calculations), one file per screen, `events.js` (user actions, loaded last) |
| `public/locales/` | All interface texts, one file per language |
| `public/styles.css` | Styles |
| `server.js` | Local server with the SQLite database and backups |
| `main.js`, `preload.js` | Desktop app (Electron) |

## Translating

All texts live in `public/locales/` (`en.js` and `nl.js`). To add a language: copy `en.js`, translate the texts, add the language to `LOCALE_TAGS` in `public/js/i18n.js` and its script to `public/index.html`, then run `npm run check-locales`.

## Licence

MIT. The included Plus Jakarta Sans typeface is licensed under the SIL Open Font License, see `public/fonts`.
