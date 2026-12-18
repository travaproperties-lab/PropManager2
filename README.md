# PropManager 2

A local, single-user property manager. Requires Node.js 24.13 or newer. No package installation, Google login, API keys or external services required.

## Run

On Windows, double-click Demo.cmd to explore fictional records, or Portfolio.cmd to open your own portfolio. Keep the terminal open while working. Stop with Ctrl+C. Alternatively run these from the project folder.

| Command | Result |
| --- | --- |
| npm run demo | http://127.0.0.1:4174 with in-memory sample data, reset on restart |
| npm start | http://127.0.0.1:4173 with persistent local data |
| npm test | Automated checks using temporary databases |

Add properties with their total unit counts. Create one lease per occupied unit and list co-tenants together. Click any record to edit. Use a new lease for a new term to preserve rent history. Work orders track due dates, priority, status and supplier. Assets include warranty dates. Search a list by property, name or notes.

## Rent and expenses

The dashboard uses the local calendar month. Rent collected is assigned by rent month, even when payment arrives later. Expenses use payment date. The tracker supports partial payments, shows credits separately and never offsets one tenant's debt against another's credit. Dollar amounts use two decimal places. This is an operational tracker, not a bank feed or accounting system.

Every lease touching a month counts a full month's rent. Mid-month turnovers can therefore overstate expected rent. No proration, automatic credit carryover, deposits or late fees. Lease dates include the final day. Changing an existing rent changes that term's historical expectations. Refresh to see changes from another tab. Conflicting edits to the same record are rejected.

## Data and recovery

The live database is in the current user's home folder under `.propmanager2/portfolio.sqlite`. Set PROP_DATA to choose another local directory. The first write each UTC day saves a pre-change snapshot. The newest 14 daily snapshots are retained. Use **Back up now** for a separate manual snapshot, which is retained until you remove it. Copy important snapshots to protected storage on another device. A local snapshot cannot protect against disk failure.

To restore, stop the app, preserve the entire data folder in a separate safe location, then copy a chosen snapshot into a fresh data folder as `portfolio.sqlite`. Restart and check records. Backups contain the same private information as the live database. Keep all data outside the repository.

## Boundaries

The server listens only on IPv4 loopback. There is no application login or database encryption. Use a trusted computer with a protected OS account and disk encryption. Other local processes can access the service. Do not expose it to the internet or a shared network. This version has no cloud sync, file uploads, automated notifications, payment processing or migration from an existing portfolio. Never commit real records or credentials.

## Implementation

Node HTTP, built-in SQLite, vanilla browser modules. The browser sends individual record mutations. SQLite transactions enforce linked records, unit capacity, lease dates and revision checks. The UI refreshes the portfolio after a successful write. Designed for small portfolios.
