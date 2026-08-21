# Airtable Product Sync — a Shopify app

Copies a Shopify store's products and variants into an Airtable base, and keeps
them up to date automatically.

This README is written for someone who is **not** a developer. If a step
assumes knowledge you don't have, that's a bug in this document — say so and it
gets fixed.

---

## Where the build has got to

| Step | What it does | Status |
|---|---|---|
| 1 | App installs on a Shopify store, runs, and is reachable on the internet | ✅ **Done** |
| 2 | App can read products from Shopify | Not started |
| 3 | App can connect to Airtable and create a base | Not started |
| 4 | First full catalogue import, with a progress bar | Not started |
| 5 | Live updates — change a product in Shopify, Airtable follows | Not started |
| 6 | Status page: last sync, records synced, errors | Not started |
| 7 | Survives a 5,000-product catalogue | Not started |

**Nothing syncs yet.** Step 1 builds the foundation: the app installs, holds a
valid connection to Shopify, answers Shopify's legally-required privacy
webhooks, and can be deployed. That is all it does so far, on purpose.

---

## The accounts you need, and when

You do not need all of these yet. Set them up in this order, when the table
says so. **Never share a password or a card number — only the specific values
listed in "What to hand over".**

| # | Account | Cost | Needed for | What to hand over |
|---|---|---|---|---|
| 1 | [Shopify Partner](https://partners.shopify.com) | Free | Step 1 | Nothing — you create the app yourself |
| 2 | Shopify development store | Free | Step 1 | The store address, e.g. `my-test-store.myshopify.com` |
| 3 | [Render](https://render.com) (hosting + database) | ~$14/month | Step 1 deploy | The live URL Render gives you |
| 4 | [Airtable](https://airtable.com) | See warning below | Step 3 | Nothing — you create the integration yourself |
| 5 | A domain name | ~$12/year | Before the App Store listing | Nothing yet |

You do **not** need a domain to get going. Render gives you a working web
address like `your-app.onrender.com` for free, and that is enough for
development and for the first real merchants.

### ⚠️ Read this before you promise anything to a merchant

**Airtable's free plan cannot run this app on a real store.** Its limits are
1,000 records per base and **1,000 API calls per month**. One 5,000-product
store needs roughly 1,500 API calls just for the first import — so a free
Airtable account runs out before the first sync finishes.

A merchant using this app realistically needs **Airtable Team (~$20 per editor
per month)**, which allows 50,000 records per base and 100,000 API calls per
month.

That matters for pricing: the real cost to a merchant is your $19/month **plus**
their Airtable bill. It has to be said plainly on your pricing page. Merchants
who discover it after paying leave one-star reviews.

---

## Running it on your own computer

You only need this if you want to see the app working locally. If you'd rather
go straight to a live version, skip to **Deploying**.

### One-time setup

**1. Install the tools**

- [Node.js](https://nodejs.org) version 22.12 or later — the programming
  language runtime this app is written for.
- [Postgres](https://www.postgresql.org/download/) — the database.
- The Shopify CLI, by running this in a terminal:
  ```
  npm install -g @shopify/cli@latest
  ```

**2. Install the app's dependencies**

In a terminal, in this folder:

```
npm install
```

**3. Create your settings file**

```
cp .env.example .env
```

Open the new `.env` file in a text editor. It explains each line. You can leave
the Shopify values blank for now — the next step fills them in.

`.env` holds secrets and is never committed to git. That is deliberate.

**4. Create the local database**

```
createdb airtable_sync_dev
npm run db:deploy
```

**5. Connect the app to your Shopify Partner account**

```
npm run config:link
```

This asks you to log in, then to pick or create an app. Choose **Create a new
app** and call it whatever you like. It writes your app's ID into
`shopify.app.toml` automatically.

### Every time you want to work on it

```
npm run dev
```

The first time, it asks which development store to install on. Pick your
development store. It then prints a URL — open it, and you'll land on the app
inside Shopify admin.

Leave this running while you work. It gives the app a temporary public web
address so Shopify can reach your laptop, and reloads the page when a file
changes.

---

## Deploying (making it live on the internet)

We use **Render**. It watches this repository and redeploys automatically every
time the code changes — there is nothing to upload by hand.

### First deploy

**1.** Create an account at [render.com](https://render.com) and connect it to
this GitHub repository.

**2.** In Render, choose **New → Blueprint** and point it at this repo. Render
reads `render.yaml` and creates two things: the web server, and a Postgres
database with daily backups.

**3.** Render will ask you for three values. Get them from your app's page in
the [Shopify Partner Dashboard](https://partners.shopify.com), under
**Overview → Client credentials**:

| Render asks for | Where it comes from |
|---|---|
| `SHOPIFY_API_KEY` | "Client ID" in the Partner Dashboard |
| `SHOPIFY_API_SECRET` | "Client secret" in the Partner Dashboard — **this one is a password, treat it like one** |
| `SHOPIFY_APP_URL` | Your Render address, e.g. `https://shopify-airtable-sync.onrender.com` |

These are stored in Render, not in this repository. That is why `render.yaml`
says `sync: false` next to them.

**4.** Once Render says the deploy is **live**, check it in your browser:

```
https://your-app-name.onrender.com/healthz
```

You should see `{"status":"ok"}`. That means the server is running **and** it
can reach its database. If you see anything else, go to **Troubleshooting**.

**5.** Tell Shopify where the app now lives. In this folder, run:

```
npm run deploy
```

This pushes `shopify.app.toml` — including the privacy webhooks — to Shopify.

### After the first deploy

Nothing. Push a change to the `claude/shopify-airtable-sync-kh7li9` branch and
Render rebuilds and restarts on its own. If a new version fails to start,
Render keeps the old one running rather than taking the app down — that's what
the health check in `render.yaml` is for.

### What it costs

| Item | Plan | Cost |
|---|---|---|
| Web server | Starter | ~$7/month |
| Postgres database | Basic 256MB | ~$7/month |

Render offers both for free, and we are deliberately not using the free tiers:
the free database is **deleted after 30 days** and has **no backups**. Losing
the database means every connected merchant has to reinstall and re-sync.

---

## Troubleshooting

### The app shows a blank screen or "refused to connect" inside Shopify

`SHOPIFY_APP_URL` doesn't match where the app actually lives. Check the value in
Render's dashboard matches your Render address exactly — `https://`, no
trailing slash.

### `/healthz` returns `{"status":"error"}`

The web server is running but can't reach the database. In Render, check the
database is not suspended (free databases suspend and then get deleted), and
that `DATABASE_URL` is still linked to it under the web service's Environment
tab.

### "Deploy failed" in Render

Open the failed deploy in Render and read the log from the top. The first red
line is the real error; everything after it is noise. The most common causes:

- A change was pushed that doesn't compile. Run `npm run typecheck` and
  `npm run build` locally first — both must pass.
- `package-lock.json` wasn't committed. The deploy uses `npm ci`, which refuses
  to run without it.

### Shopify says the app isn't responding to webhooks

Run `npm run deploy` again. Webhook addresses live in `shopify.app.toml` and
only reach Shopify when you deploy the configuration.

### I think a secret has leaked

Rotate it immediately — do not wait:

1. Shopify Partner Dashboard → your app → **Client credentials** → rotate the
   client secret.
2. Paste the new value into Render's Environment tab.
3. Render redeploys automatically.

Anyone holding your client secret can impersonate your app to every merchant
who installed it.

---

## How the pieces fit together

```
Shopify store
     │  (1) merchant installs the app
     ▼
This app, running on Render ──► Postgres database on Render
     │                            stores the connection to each shop
     │
     └─ (later, Step 3+) ──► the merchant's Airtable base
```

Files worth knowing about:

| File | What it is |
|---|---|
| `shopify.app.toml` | The app's settings as Shopify sees them: permissions, webhooks |
| `render.yaml` | The deployment recipe — what Render builds and runs |
| `.env.example` | A blank copy of the settings file, safe to commit |
| `prisma/schema.prisma` | The shape of the database |
| `app/routes/` | One file per page or webhook address |
| `app/routes/healthz.tsx` | The "is it alive?" check Render uses |

---

## Security decisions made here

- **The app asks only for `read_products`.** v1 only reads, so it only asks to
  read. It is not technically able to change anything in a merchant's store.
- **Secrets live in environment variables**, never in the code. `.env` is
  excluded from git.
- **Privacy webhooks are signature-checked.** Every webhook Shopify sends is
  cryptographically signed. Requests with a missing or wrong signature are
  rejected before any code runs — this is tested and confirmed working.
- **Logs never contain tokens, and never contain shopper personal data.** When
  a privacy webhook arrives, we log the customer's ID number but never their
  email address.

### One known gap, to be closed in Step 3

The Shopify access token is currently stored in the database as plain text.
Render encrypts its database storage, so it is not lying around in the open —
but it is not separately encrypted by this app.

The brief asks for tokens to be encrypted at rest by us, and it will be: Step 3
introduces app-level encryption for the Airtable token, and the Shopify token
will move behind the same encryption at the same time, so there is one
mechanism rather than two. Flagging it here rather than quietly skipping it.

---

## Changing the database

If `prisma/schema.prisma` changes, the database has to be told:

```
npm run db:migrate -- --name short_description_of_change
```

This writes a numbered migration file. Commit it. Render applies it
automatically on the next deploy, so the live database never falls out of step
with the code.

---

## Useful commands

| Command | What it does |
|---|---|
| `npm run dev` | Run the app locally, connected to a development store |
| `npm run build` | Compile the app — must pass before deploying |
| `npm run typecheck` | Check for programming mistakes without running anything |
| `npm run lint` | Check code style |
| `npm run deploy` | Push app settings (permissions, webhooks) to Shopify |
| `npm run db:studio` | Open a visual browser for the database |
