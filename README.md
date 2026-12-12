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
| Unlock PDF | Client-side | pdf-lib |
| PDF to JPG | Client-side | pdfjs-dist (renders pages to canvas) |
| JPG to PDF | Client-side | pdf-lib (embeds images) |
| Word to PDF | API | LibreOffice headless |
| PDF to Word | API | Python (pdf2docx) |
| PPT to PDF | API | LibreOffice headless |
| PDF to PPT | API | Python (pdf2image + python-pptx) |
| Excel to PDF | API | LibreOffice headless |
| PDF to Excel | API | Python (pdfplumber + openpyxl) |
| HTML to PDF | API | LibreOffice headless |
| PDF to PDF/A | API | LibreOffice headless |

**Client-side** tools run entirely in the browser — no files leave the user's device.
**API** tools send files to a self-hosted LibreOffice API backend for processing.

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui
- **PDF Processing (client):** pdf-lib, pdfjs-dist
- **PDF Processing (server):** LibreOffice headless, Python (pdf2docx, pdfplumber, openpyxl)
- **Backend API:** Node.js + Express (LibreOffice wrapper), Flask (Python PDF conversions)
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
│   ├── server.js           # Express API (LibreOffice + proxy to Python)
│   ├── python-service/     # Flask API (pdf2docx, pdfplumber, pdf2image)
│   ├── docker-compose.yml  # Redis, LibreOffice API, Python API, Nginx
│   └── nginx.conf          # Reverse proxy config
└── supabase/
    └── setup.sql           # Database schema
```

## Getting Started

### Prerequisites

- Node.js 18+
- npm

### Local Development

```bash
# Clone the repo
git clone https://github.com/your-username/we-love-pdf.git
cd we-love-pdf

# Install dependencies
npm install

# Create environment file
cp .env.example .env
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
VITE_LIBREOFFICE_API_KEY=your-api-key
VITE_ADMIN_PASSWORD=your-admin-password
```

> Client-side tools (Merge, Rotate, Watermark, Unlock) work without any env vars. API-based tools require Supabase and the LibreOffice API to be configured.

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

### GitHub Actions and SSH deployment

[PDF Ghar CI/CD](.github/workflows/ci-cd.yml) builds the frontend and checks the API on pushes to `testing` and `main`, pull requests into `main`, and manual runs. API or workflow changes also start the Docker stack on the runner and convert a sample HTML file to PDF through HTTPS. Amplify still publishes the frontend.

The SSH job updates an **existing** Docker Compose installation on Lightsail. It runs only after CI passes on `main`, for API or workflow changes or a manual run. Deployment starts disabled.

1. Verify the server already runs the `libreoffice-api` and `python-api` containers. The SSH user needs write access to the API files, Docker Compose v2 with `--wait`, Bash, Python 3, curl and flock. The API directory must contain `docker-compose.yml`, the other API files and a private `.env` with `API_KEY` and `REDIS_PASSWORD`. Keep the certificate for `api.pdfghar.in` under `/etc/letsencrypt/live/api.pdfghar.in/`.
2. Add a dedicated deployment public key to the server user's `~/.ssh/authorized_keys`. The GitHub runner must be able to reach the SSH port. A key for the server to clone from GitHub handles the opposite direction.
3. In **Settings → Secrets and variables → Actions**, add these repository secrets. Never commit private keys or the server `.env`.

| Secret | Value |
| --- | --- |
| `SSH_HOST` | Server DNS name or IP address without a URL scheme |
| `SSH_PRIVATE_KEY` | Complete matching private key with line breaks, usable without an interactive passphrase |
| `SSH_KNOWN_HOSTS` | Verified OpenSSH known_hosts entry for the same host and port |
| `SSH_USER` | Optional, defaults to `ubuntu` |
| `SSH_PORT` | Optional, defaults to `22` |

For example, when connecting to `api.pdfghar.in` on port 22, get the host entry from the **trusted Lightsail console** on that server.

```bash
awk '{print "api.pdfghar.in " $1 " " $2}' /etc/ssh/ssh_host_ed25519_key.pub
```

Use the exact `SSH_HOST` value instead of the example hostname. For a custom port, use `[hostname]:port` as the first field.

4. In the **Variables** tab, set `DEPLOY_PATH` if the Compose directory differs from `/home/ubuntu`. Set the repository variable `DEPLOY_ENABLED` to `true` only when ready to deploy.
5. Open **Actions → PDF Ghar CI/CD → Run workflow**, select `main` and run it. Check the deploy job and `https://api.pdfghar.in/health`. Set `DEPLOY_ENABLED` to `false` to pause future deployments.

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
