# PDF Ghar

Free online PDF tools — merge, split, compress, convert, rotate, watermark, and more. Built with React, TypeScript, and Tailwind CSS.

**Live:** [https://pdfghar.in](https://pdfghar.in)

## Tools

| Tool | Type | How It Works |
|------|------|--------------|
| Merge PDF | Client-side | pdf-lib |
| Split PDF | API | LibreOffice API |
| Compress PDF | API | LibreOffice API |
| Rotate PDF | Client-side | pdf-lib |
| Watermark PDF | Client-side | pdf-lib |
| Unlock PDF | Client-side | PDF.js verifies the password and pdf-lib saves an image-only copy |
| PDF to JPG | Client-side | pdfjs-dist (renders pages to canvas) |
| JPG to PDF | Client-side | pdf-lib (embeds images) |
| Word to PDF | API | LibreOffice headless |
| PDF to Word | API | Python (pdf2docx) |
| PPT to PDF | API | LibreOffice headless |
| PDF to PPT | API | Python (pdf2image + python-pptx) |
| Excel to PDF | API | LibreOffice headless |
| PDF to Excel | API | Python (pdfplumber + openpyxl) |
| HTML to PDF | API | LibreOffice headless |
| PDF to PDF/A | API | Ghostscript |

**Client-side** tools run entirely in the browser — no files leave the user's device.
**API** tools send files to a self-hosted LibreOffice API backend for processing.

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui
- **PDF Processing (client):** pdf-lib, pdfjs-dist
- **PDF Processing (server):** LibreOffice headless, Python (pdf2docx, pdfplumber, openpyxl)
- **Backend API:** Go (LibreOffice and Ghostscript), Flask (Python PDF conversions)
- **Database/Storage:** Supabase (job tracking, file storage)
- **Deployment:** AWS Amplify (frontend), AWS Lightsail (API backend via Docker)

## Project Structure

```
├── src/
│   ├── pages/              # All tool pages + Index, About, Admin, NotFound
│   ├── components/         # Header, Hero, ToolCard, AdminDashboard, UI components
│   ├── hooks/              # use-toast
│   └── lib/                # supabase, databaseService, pdfOperations,
│                           # conversionUtils, libreofficeApi, cleanupService,
│                           # fileExpirationService
├── public/                 # Logo, brand-logo, robots.txt, sitemap.xml
├── libreoffice-api/        # Self-hosted conversion API (Docker)
│   ├── main.go             # Go API (LibreOffice + proxy to Python)
│   ├── python-service/     # Flask API (pdf2docx, pdfplumber, pdf2image)
│   ├── docker-compose.yml  # Redis, LibreOffice API, Python API, Nginx
│   └── nginx.conf          # Reverse proxy config
└── supabase/
    └── setup.sql           # Database schema
```

## Getting Started

### Prerequisites

- Node.js 22 (22.12 or newer)
- npm

### Local Development

```bash
# Clone the repo
git clone https://github.com/Rameshwar-18/pdfghar.git
cd pdfghar

# Install dependencies
npm install

# Create environment file
touch .env
# Edit .env with your keys (see Environment Variables below)

# Start dev server
npm run dev
```

The app runs at `http://localhost:8080`.

### Environment Variables

Create a `.env` file in the project root:

```env
VITE_SUPABASE_URL=your-supabase-project-url
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
VITE_LIBREOFFICE_API_URL=https://your-api-domain.com
```

Browser tools work without environment variables. API tools require only the two LibreOffice settings. Conversion inputs and generated files go directly between the browser and the API. Supabase is optional for reporting, job metadata and administration.

### Admin access and existing installations

The dashboard uses Supabase Auth. Only publishable or legacy anonymous keys belong in the browser. Remove any old `VITE_ADMIN_PASSWORD` and `VITE_LIBREOFFICE_API_KEY` settings from Amplify and revoke the exposed values wherever used. Remove `API_KEY` on the API host. Deploy the updated server and immediately rebuild the frontend, then invalidate old cached assets. Old clients must refresh.

The Go API starts a private headless LibreOffice desktop in advance. Office jobs share one serial worker, recycled after 20 documents or on failure. A separate command-line conversion retries failed imports. Redis holds only opaque queue IDs. Set `QUEUE_CONCURRENCY=1` on a single vCPU. The dashboard still uses the `nodeApi` JSON field for compatibility.

Conversion inputs and outputs stay in temporary files. The API removes them when the response finishes or fails. Both services check every second for abandoned files at least 60 seconds old, including after a restart. Active transfers and conversions are protected. Conversion documents and filenames are excluded from Supabase and Redis. The browser keeps any copies the user downloads.

The public tools request a single-use ticket for each upload. Tickets expire after two minutes and are bound to the operation, origin and IP. They work with one Go process. They prevent replay but do not authenticate anonymous visitors. Keep rate limits enabled. For local development add the exact local frontend origin to `ALLOWED_ORIGINS`. Only trusted server integrations need a fresh `SERVER_API_KEY` generated with `openssl rand -hex 32`. Leave it unset for browser-only use.

1. Review and run [supabase/setup.sql](supabase/setup.sql) separately in your Supabase SQL editor. It replaces the previous anonymous policies for PDF Ghar. Deploying the website does not update database permissions.
2. In the intended Supabase project, create or select the administrator under Authentication → Users. Set the trusted user's `app_metadata.role` to `admin` with a server-side Auth admin client. Use the account's verified user ID and keep unrelated metadata intact. See [Supabase row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security).
3. Set the two frontend Supabase variables above and sign in at `/admin` with that account's email and password. Sign out and back in after a role change.
4. For private server metrics, set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in the API server's private `.env` for the same project. Use the trusted HTTPS API origin. Leave both blank to disable these integrations. Public health checks still use `/health`.

Visitors can submit reports with a PNG, JPEG or WebP screenshot up to 5 MB. The SQL restricts access to reports, files and job history to administrators. Existing projects retain their current policies until the SQL is applied. Review additional policies created outside this repository separately.

## Building for Production

```bash
npm run build
```

Output goes to `dist/`. The build uses code-splitting — each page is a separate chunk loaded on demand.

## Deployment

### Frontend (AWS Amplify)

1. Connect your GitHub repo in the [AWS Amplify Console](https://console.aws.amazon.com/amplify)
2. In Amplify build settings, run `npm ci` and `npm run build` and publish `dist/`.
3. Add environment variables in **App settings → Environment variables**
4. Add a **SPA rewrite rule** in Rewrites and Redirects:
   - Source: `</^[^.]+$|\.(?!(css|gif|ico|jpg|js|png|txt|svg|woff|woff2|ttf|map|json|webp|xml|mjs)$)([^.]+$)/>`
   - Target: `/index.html`
   - Type: `200 (Rewrite)`
5. Connect your custom domain (`pdfghar.in`) in Domain Management

### Conversion monitoring

Keep one worker on a single vCPU. QUEUE_MAX_WAITING defaults to five additional requests. The cap counts uploads, jobs and transfers. At capacity the API returns HTTP 503 with a 15-second retry hint. The website polls GET /conversion-status with the spent ticket header while a transfer is active. Status requires the same origin and IP and never returns names or content.

Check docker compose logs --tail 50 libreoffice-api for conversion durations, outcomes and 30-second resource samples. The private dashboard shows API container CPU (one core), RAM, average successful conversion time and counts since restart. The Python worker is a separate container. Use docker stats for the full stack.

GitHub Actions checks both public TLS certificates daily. Enable failed workflow notifications to receive alerts for verification failures or fewer than 14 days left. Scanned or unparseable Word pages may be rendered as images without editable text.

### GitHub Actions and SSH deployment

[PDF Ghar CI/CD](.github/workflows/ci-cd.yml) runs lint, type checks, a frontend build, browser smoke tests, disposable PostgreSQL tests and API checks on pushes to `testing` and `main`, pull requests into `main`, and manual runs. API or workflow changes also start the Docker stack on the runner and convert a sample HTML file to PDF through HTTPS. Amplify still publishes the frontend.

The SSH job updates the existing Docker Compose installation on the API server. With `DEPLOY_ENABLED=true`, a push to `main` automatically deploys after CI passes only if the push changes files under `libreoffice-api/`. Frontend-only, documentation-only and workflow-only changes outside that directory do not trigger an API deployment. Pull requests and pushes to `testing` run CI only. Manual deployment remains available on `main` using the deploy checkbox.

1. Verify the server already runs the `libreoffice-api` and `python-api` containers. The SSH user needs write access to the API files, Docker Compose v2 with `--wait`, Bash, Python 3, curl and flock. The API directory must contain `docker-compose.yml`, the other API files and a private `.env` with `REDIS_PASSWORD`. Keep the certificate for `api.pdfghar.in` under `/etc/letsencrypt/live/api.pdfghar.in/`.
2. Add a dedicated deployment public key to the server user's `~/.ssh/authorized_keys`. The GitHub runner must be able to reach the SSH port. A key for the server to clone from GitHub handles the opposite direction.
3. In **Settings → Secrets and variables → Actions**, add these repository secrets. Never commit private keys or the server `.env`.

| Secret | Value |
| --- | --- |
| `SSH_HOST` or `SERVER_HOST` | Server DNS name or IP address without a URL scheme |
| `SSH_PRIVATE_KEY` or `SERVER_SSH_KEY` | Complete matching private key with line breaks, usable without an interactive passphrase |
| `SSH_KNOWN_HOSTS` | Optional verified OpenSSH known_hosts override. The default pins the production Ed25519 host key. |
| `SSH_USER` or `SERVER_USER` | Optional, defaults to `ubuntu` |
| `SSH_PORT` or `SERVER_PORT` | Optional, defaults to `22` |

For example, when connecting to `api.pdfghar.in` on port 22, get the host entry from the **trusted server console** on that server.

```bash
awk '{print "api.pdfghar.in " $1 " " $2}' /etc/ssh/ssh_host_ed25519_key.pub
```

Use the exact `SSH_HOST` value instead of the example hostname. For a custom port, use `[hostname]:port` as the first field.

4. In the **Variables** tab, set `DEPLOY_PATH` if the Compose directory differs from `/home/ubuntu/pdfghar`. Only set `DEPLOY_ENABLED` to `true` for automatic deployment of API changes on pushes to `main`.
5. Open **Actions → PDF Ghar CI/CD → Run workflow**, select `main`, check **Deploy the tested API to production over SSH** and run it. Leaving the box unchecked runs tests only. Check the deploy job and `https://api.pdfghar.in/health`. Set `DEPLOY_ENABLED` to `false` to pause future deployments.

The job transfers only the listed API files and [deployment script](.github/deploy-api.sh). It builds in a temporary directory, retains server credentials and volumes, and recreates Nginx after the API containers become healthy. Expect a brief interruption. If activation or the HTTPS check fails, it attempts to restore the previous files and image tags.

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start dev server on port 8080 |
| `npm run build` | Production build to `dist/` |
| `npm run preview` | Preview production build locally |
| `npm run lint` | Run ESLint |

## License

Private project. All rights reserved.
