# Local setup

RupeeFlow uses Node.js 24, separate client and server lockfiles, and MongoDB. The guarded local launcher is designed to protect an existing local replica set. A fresh clone does not include credentials, database files, private identity configuration or the Windows portable runtime.

## Install dependencies

Use a supported Node.js 24 installation. The Windows launcher specifically requires the verified portable **24.24.0** runtime described below. In PowerShell use `npm.cmd` for npm commands.

```bash
git clone https://github.com/rahul769014/rupeeflow-expense-tracker.git
cd rupeeflow-expense-tracker
```

On Linux or macOS, select native Node.js 24 before installing or running build and test commands. On Windows, obtain the official Node.js 24.24.0 Windows x64 ZIP, verify its checksum against the official Node.js release checksums, and extract it under `work/tools/node-v24.24.0-win-x64/`. Select it in the current PowerShell session before continuing.

```powershell
$rfNode = Join-Path (Get-Location) 'work\tools\node-v24.24.0-win-x64'
if (!(Test-Path (Join-Path $rfNode 'node.exe'))) { throw 'Portable Node runtime missing' }
$env:PATH = "$rfNode;$env:PATH"
if ((node.exe --version) -ne 'v24.24.0') { throw 'Incorrect Node runtime' }
```

Install each package from its lockfile. Use `npm.cmd` in PowerShell.

```bash
cd client
npm ci
cd ../server
npm ci
cd ..
```

## Configure a private local environment

Use the example files in `client/` and `server/` as templates. Keep real values in the ignored environment files and never commit them. Use only a local development configuration for local work. Razorpay requires Test Mode credentials for checkout. Cloudinary credentials are needed for photo operations. Public Money Guide is rule-based and does not require Gemini. Keep internal chat disabled and the AI daily limit at zero unless conducting an explicitly approved, isolated development exercise.

The guarded Windows launcher requires an existing local MongoDB replica set, its verified storage identity and a private `.env.local-dev.json` configuration. The configuration identifies the expected database, executable, storage and replica identity. Obtain these values from the authorized owner of that local installation. Do not point the launcher at Atlas, change its identity checks, or create a replacement database to get past a failure. A fresh clone needs a separately authorized local provisioning process before this launcher can run.

## Start and stop

On Windows, double-click `Start-RupeeFlow.cmd` or run the following from the project root with the portable runtime selected.

```powershell
npm.cmd run dev:local
```

Keep the launcher terminal open. It checks the local database identity and service readiness before opening `http://127.0.0.1:5199/`. Stop it with Ctrl+C in that terminal and allow the guarded shutdown to finish. If an identity or port check fails, investigate the reported issue before trying again. Do not start the API or Vite directly against persistent data.

The guarded local launcher is Windows-specific. Native Node.js 24 can run the cross-platform build and isolated test commands on other supported systems. Hosted deployments need their own private configuration and database safeguards.

## Build and isolated tests

With Node.js 24 selected, run the following from the project root. On Windows replace `npm` with `npm.cmd`.

```bash
cd client
npm test
npm run build
cd ..
npm run test:server:local
npm run test:e2e:local
```

The backend and E2E harnesses require a MongoDB executable for a disposable local replica. Set `RUPEEFLOW_TEST_MONGOD` to its absolute path if needed. E2E also requires the supported Playwright browser. These commands use isolated synthetic data; do not substitute a hosted or persistent database. See the [CI workflow](../.github/workflows/ci.yml) for the automated build and test setup.

Return to the [project README](../README.md) or [documentation index](README.md).
