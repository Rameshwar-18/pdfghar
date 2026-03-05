# Frontend Setup Guide - LibreOffice API Integration

## Step 1: Create Environment Variables File

Create a `.env.local` file in your project root (`e:\Coding\we love pdf\.env.local`) with the following content:

```env
# LibreOffice API Configuration
VITE_LIBREOFFICE_API_URL=http://13.202.143.159
VITE_LIBREOFFICE_API_KEY=6a1f9c3d7b4e2a8f0d5c9e1b3a7f4d6c8e2b1a9d3f5c7e4b6a8d0f1c2e3b4a5

# Your existing Supabase variables (keep these)
VITE_SUPABASE_URL=your-existing-supabase-url
VITE_SUPABASE_ANON_KEY=your-existing-supabase-key
```

**Note:** 
- Replace `your-existing-supabase-url` and `your-existing-supabase-key` with your actual Supabase values
- After setting up HTTPS, change `http://` to `https://` in `VITE_LIBREOFFICE_API_URL`

## Step 2: Update CORS on Lightsail Server

Your frontend needs to be allowed by the API's CORS policy. Run this on your Lightsail server:

```bash
cd ~/libreoffice-api

# Get your Amplify domain (replace with your actual domain)
# Example: https://main.d123abc456def.amplifyapp.com

# Update docker-compose.yml to set ALLOWED_ORIGINS
# Or create a .env file on the server:
cat > .env << 'EOF'
API_KEY=6a1f9c3d7b4e2a8f0d5c9e1b3a7f4d6c8e2b1a9d3f5c7e4b6a8d0f1c2e3b4a5
ALLOWED_ORIGINS=https://your-amplify-domain.amplifyapp.com,http://localhost:8080
PYTHON_API_URL=http://python-api:3001
EOF

# Update docker-compose.yml to use .env file
# Add this to the libreoffice-api service:
#   env_file:
#     - .env

# Restart the service
docker compose down
docker compose up -d
```

## Step 3: Configure AWS Amplify Environment Variables

Since your frontend is deployed on AWS Amplify, you need to set environment variables there:

### Option A: Via AWS Amplify Console

1. Go to [AWS Amplify Console](https://console.aws.amazon.com/amplify)
2. Select your app
3. Go to **App settings** → **Environment variables**
4. Add these variables:
   - `VITE_LIBREOFFICE_API_URL` = `http://13.202.143.159` (or `https://your-domain.com` after SSL)
   - `VITE_LIBREOFFICE_API_KEY` = `6a1f9c3d7b4e2a8f0d5c9e1b3a7f4d6c8e2b1a9d3f5c7e4b6a8d0f1c2e3b4a5`
5. Click **Save**
6. **Redeploy** your app (Amplify will automatically redeploy, or trigger a new build)

### Option B: Via amplify.yml

If you have an `amplify.yml` file, add environment variables there:

```yaml
version: 1
frontend:
  phases:
    preBuild:
      commands:
        - npm ci
    build:
      commands:
        - npm run build
  artifacts:
    baseDirectory: dist
    files:
      - '**/*'
  cache:
    paths:
      - node_modules/**/*
env:
  variables:
    VITE_LIBREOFFICE_API_URL: http://13.202.143.159
    VITE_LIBREOFFICE_API_KEY: 6a1f9c3d7b4e2a8f0d5c9e1b3a7f4d6c8e2b1a9d3f5c7e4b6a8d0f1c2e3b4a5
```

## Step 4: Test Locally

1. Make sure `.env.local` exists with the correct values
2. Restart your dev server:
   ```bash
   npm run dev
   ```
3. Test a conversion (e.g., PDF to Word)
4. Check the browser console for any errors

## Step 5: Deploy to Amplify

1. Commit your changes (`.env.local` is gitignored, so it won't be committed - that's correct!)
2. Push to your repository
3. Amplify will automatically build and deploy
4. Make sure environment variables are set in Amplify Console (Step 3)

## Step 6: After Setting Up HTTPS

Once you set up HTTPS on your Lightsail server:

1. Update `.env.local` locally:
   ```env
   VITE_LIBREOFFICE_API_URL=https://your-domain.com
   ```

2. Update AWS Amplify environment variable:
   - Change `VITE_LIBREOFFICE_API_URL` to `https://your-domain.com`

3. Update CORS on Lightsail server:
   ```bash
   # Update .env file on server
   ALLOWED_ORIGINS=https://your-amplify-domain.amplifyapp.com,https://your-api-domain.com
   ```

## Troubleshooting

### "VITE_LIBREOFFICE_API_URL is not configured"
- Make sure `.env.local` exists in project root
- Restart dev server after creating `.env.local`
- Check that variable names start with `VITE_`

### CORS errors in browser
- Check that your Amplify domain is in `ALLOWED_ORIGINS` on the server
- Restart the libreoffice-api container after updating CORS

### API key errors
- Verify the API key matches on both frontend and server
- Check that `x-api-key` header is being sent (check Network tab in browser)

### Connection refused
- Verify the Lightsail IP is correct: `13.202.143.159`
- Check that ports 80/443 are open in Lightsail firewall
- Test API directly: `curl http://13.202.143.159/health`

## Quick Checklist

- [ ] Created `.env.local` with API URL and key
- [ ] Updated CORS on Lightsail server with Amplify domain
- [ ] Set environment variables in AWS Amplify Console
- [ ] Tested locally with `npm run dev`
- [ ] Deployed to Amplify
- [ ] Tested conversion in production

