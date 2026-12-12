# Azure Linux App Service Deployment Runbook

This repository deploys the static Astro site to **Azure Linux App Service** (Standard `S1` with a `staging` deployment slot) while keeping **GitHub Pages** available as an independent manual workflow.

Normal pushes to `main` run CI validation only and never write to Azure or GitHub Pages.

## Workflow Topology

| Workflow       | File                                   | Trigger                                   | Azure / Pages Auth                                 | Purpose                                                                                                                                                  |
| -------------- | -------------------------------------- | ----------------------------------------- | -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CI             | `.github/workflows/ci.yml`             | PR, push to `main`                        | None                                               | Calls the shared build and validation workflow                                                                                                           |
| Reusable Build | `.github/workflows/reusable-build.yml` | `workflow_call` only                      | None                                               | Frozen install, format, Astro check, tests, Astro build (`BASE_PATH=/`), ZIP packaging, unzipped runtime smoke, and offline Bicep validation             |
| Release Azure  | `.github/workflows/release-azure.yml`  | `workflow_dispatch` only (`main`-guarded) | OIDC (`id-token: write` on `deploy` job only)      | Builds verified ZIP via shared build, deploys same run's ZIP to `staging`, runs bounded smoke checks, swaps `staging -> production`, smokes `production` |
| Infra Azure    | `.github/workflows/infra-azure.yml`    | `workflow_dispatch` only (`main`-guarded) | OIDC (`id-token: write` on `what-if`/`apply` jobs) | Provisions/updates Plan, Web App, and `staging` slot in an existing Resource Group (`what-if` or confirmed `apply`)                                      |
| Deploy Pages   | `.github/workflows/deploy.yml`         | `workflow_dispatch` only                  | GitHub Pages OIDC                                  | Preserves existing GitHub Pages publishing when explicitly triggered                                                                                     |

## Runtime Packaging Contract

- Astro builds with `BASE_PATH=/` and a validated final HTTPS `SITE_URL`.
  - CI permits a `*.invalid` placeholder (`https://ci-placeholder.cohort.invalid`) only when `allow_placeholder_site_url: true`.
  - Release builds reject missing, HTTP, local, subpath, or placeholder `SITE_URL` values before building.
- `pnpm azure:package` produces `dist/azure/cohort-website.zip` + `.sha256` containing:
  - `package.json` (minimal ESM runtime manifest)
  - `server.mjs` (thin Node HTTP static server backed by pinned `sirv`, binding to `0.0.0.0` and Azure's `PORT`)
  - `node_modules/` (`sirv` and its pure-JS runtime dependencies copied without symlinks; no install on Azure, no `astro preview`)
  - `public/` (built Astro output and an opaque release ID at `/_release.txt`)
- App Service runs `NODE|24-lts` with explicit startup `node server.mjs`, `SCM_DO_BUILD_DURING_DEPLOYMENT=false`, `ENABLE_ORYX_BUILD=false`, ordinary ZIP extraction (no `WEBSITE_RUN_FROM_PACKAGE`), HTTPS-only, TLS 1.2+, and SCM/FTP basic publishing credentials disabled on both the production site and `staging` slot.
- `az webapp deploy` uses Microsoft Entra ID authentication (supported on Azure CLI 2.48.1+ with SCM basic auth disabled).

## One-Time Azure & GitHub Setup

No subscription, tenant, or client GUIDs are stored in source control. Configure them in protected GitHub Environments.

### 1. GitHub Environments & Branch Rules

Create **two separate protected GitHub Environments**, both restricted to the `main` branch with required reviewers:

1. `azure-infra-eastasia` (used by `Infra Azure` for the East Asia target)
2. `cohort-website-release-environment` (shared by `Release Azure` across all targets)

Configure the shared release identity once. In **Settings -> Secrets and variables -> Actions -> Variables**, set the repository variable `AZURE_REGIONS` to a JSON array such as `["eastasia"]`. Both workflows validate the dispatch input against this variable before signing in to Azure. Infra passes the selected region to the reusable Bicep template. Each run targets one region, and changing the variable does not deploy anything.

Resource names are derived from that region:

- Resource group: `rg-corhort-website-<region>` (keeps the existing `corhort` spelling). It must exist before `Infra Azure` runs; the workflow stays scoped to that resource group.
- App Service plan: `asp-cohort-web-<region>`.
- Web App: `cohort-website-<region>`. App Service names must be globally unique.
- Staging slot: `staging`, scoped to its Web App.

For East Asia, these are `rg-corhort-website-eastasia`, `asp-cohort-web-eastasia`, and `cohort-website-eastasia`. GitHub doesn't need variables for resource names. If a previously provisioned app or plan has a different name, review `what-if` before applying: a naming change does not rename existing resources.

| Scope                                | Kind                | Name                                                          | Value                                                                                                  |
| ------------------------------------ | ------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Repository                           | Variable            | `AZURE_REGIONS`                                               | Enabled Azure regions as a JSON array (for example, `["eastasia"]`)                                    |
| Repository                           | Variable            | `AZURE_SITE_URL_EASTASIA`                                     | Final HTTPS origin (for example, `https://cohort.example.com` or `https://<webapp>.azurewebsites.net`) |
| `azure-infra-eastasia`               | Secrets             | `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID` | RG-scoped infra identity credentials                                                                   |
| `cohort-website-release-environment` | Secrets             | `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID` | Shared release identity and its target subscription                                                    |
| `cohort-website-release-environment` | Variable (optional) | `AZURE_STAGING_SLOT`                                          | Defaults to `staging` for all targets                                                                  |

### 2. RBAC Scope Split & Optional OIDC Bootstrap

Keep RBAC/FIC administration outside regular `Infra Azure` runs. Separate the shared release identity from regional infra identities:

- **Infra identity (`azure-infra-eastasia`)**: `Web Plan Contributor` + `Website Contributor` at the **existing Resource Group** scope. ARM `what-if` requires the same write permissions on target resources as deployment, so both `what-if` and `apply` run inside the protected `azure-infra-eastasia` environment.
- **Shared release identity (`cohort-website-release-environment`)**: grant `Website Contributor` separately on **each target Web App** (covers the production site and its `staging` slot). Its federated credential trusts the shared release environment OIDC `sub` claim regardless of the selected region. Do not grant the release identity a resource-group or subscription-wide role.

An optional one-time bootstrap template (`infra/azure/bootstrap/oidc-identity.bicep`) requires permission to create managed identities and assign roles. Pass the exact `githubOidcSubject` emitted by GitHub. The examples below use the [immutable subject format](https://docs.github.com/en/actions/reference/security/oidc#immutable-subject-claims). If you already have a release identity, configure its federated credential and Web App role directly rather than creating another identity.

```bash
# 1) Create the RG-scoped infra identity (before first Infra Azure run)
az deployment group create \
  --resource-group "rg-corhort-website-eastasia" \
  --template-file infra/azure/bootstrap/oidc-identity.bicep \
  --parameters \
    location="eastasia" \
    identityName="id-cohort-web-infra-eastasia" \
    roleAssignmentMode="infraResourceGroup" \
    githubOidcSubject="repo:<owner>@<owner-id>/<repo>@<repo-id>:environment:azure-infra-eastasia"

# 2) Run "Infra Azure" (what-if, then apply) to provision the Plan, Web App, and staging slot

# 3) Create the shared release identity with access to the first Web App (after the app exists)
az deployment group create \
  --resource-group "rg-corhort-website-eastasia" \
  --template-file infra/azure/bootstrap/oidc-identity.bicep \
  --parameters \
    location="eastasia" \
    identityName="id-cohort-web-release" \
    roleAssignmentMode="releaseWebApp" \
    webAppName="cohort-website-eastasia" \
    githubOidcSubject="repo:<owner>@<owner-id>/<repo>@<repo-id>:environment:cohort-website-release-environment"
```

Store each deployment's `clientId` and `tenantId` outputs (plus your target subscription ID) as secrets in its corresponding GitHub Environment.

## Operating the Workflows

### Infrastructure Changes (`Infra Azure`)

1. Open **Actions -> Infra Azure -> Run workflow** on `main`.
2. Enter `target` (for example, `eastasia`) and select `action: what-if` to preview ARM changes.
3. To apply, run again on `main` with `action: apply` and `confirm_apply: apply-eastasia`.
4. `apply` shares concurrency group `azure-target-<target>` with `Release Azure` so infrastructure updates and releases never collide on the same target.

### Releasing to Azure (`Release Azure`)

1. Open **Actions -> Release Azure -> Run workflow** on `main`.
2. Enter `target` (`eastasia`). The build reads `AZURE_SITE_URL_EASTASIA`, or `AZURE_SITE_URL` if the regional variable is unset. CI is region-neutral and uses `AZURE_SITE_URL` or its CI-only placeholder.
3. Approve the `cohort-website-release-environment` prompt. The selected region determines the resource group and the Web App name.
4. The workflow builds and verifies the ZIP once, then deploys that exact ZIP to `staging` after checking its SHA-256. It queries both hostnames from Azure. Smoke checks wait for the ZIP's release ID to be served, check staging before the swap, and check production again after the swap.

## Rollback & Last-Known-Good (LKG) Recovery

### Option A: Immediate Swap Back (Only While `staging` Is Still Healthy)

After a successful slot swap, `staging` holds the immediately previous production version **only until another deployment writes to `staging`**. Never swap back after a failed deployment has overwritten `staging`.

Before a manual rollback, make sure no release or infrastructure apply is in progress for the target. Manual CLI commands do not acquire the GitHub Actions concurrency lock.

1. Verify `staging` serves the expected healthy version first:
   ```bash
   STAGING_HOST=$(az webapp show -g "<rg>" -n "<webapp>" --slot staging --query defaultHostName -o tsv)
   node deploy/azure/smoke.mjs --url "https://${STAGING_HOST}" --expected-origin "<SITE_URL>" --wait-seconds 30
   ```
2. Swap back and re-verify production:
   ```bash
   az webapp deployment slot swap -g "<rg>" -n "<webapp>" --slot staging --target-slot production
   PROD_HOST=$(az webapp show -g "<rg>" -n "<webapp>" --query defaultHostName -o tsv)
   node deploy/azure/smoke.mjs --url "https://${PROD_HOST}" --expected-origin "<SITE_URL>" --wait-seconds 60
   ```

### Option B: Redeploy Exact Last-Known-Good ZIP

Every `Release Azure` run retains its verified artifact `azure-web-<target>-<run_id>-<attempt>` (`cohort-website.zip` + `cohort-website.zip.sha256`, 90-day retention) and records its SHA-256 in the workflow summary. For longer retention, archive the same ZIP + `.sha256` to a GitHub Release or storage container.

1. Download the exact LKG ZIP and `.sha256` from the known-good workflow run and verify integrity:
   ```bash
   sha256sum -c cohort-website.zip.sha256
   RELEASE_ID=$(unzip -p cohort-website.zip public/_release.txt)
   ```
2. Deploy to `staging`, smoke `staging`, swap to `production`, and smoke `production`:

   ```bash
   az webapp deploy \
     --resource-group "<rg>" \
     --name "<webapp>" \
     --slot staging \
     --src-path cohort-website.zip \
     --type zip \
     --clean true \
     --restart true \
     --track-status true \
     --timeout 300000

   STAGING_HOST=$(az webapp show -g "<rg>" -n "<webapp>" --slot staging --query defaultHostName -o tsv)
   node deploy/azure/smoke.mjs --url "https://${STAGING_HOST}" --expected-origin "<SITE_URL>" \
     --expected-release-id "$RELEASE_ID" --wait-seconds 120

   az webapp deployment slot swap -g "<rg>" -n "<webapp>" --slot staging --target-slot production

   PROD_HOST=$(az webapp show -g "<rg>" -n "<webapp>" --query defaultHostName -o tsv)
   node deploy/azure/smoke.mjs --url "https://${PROD_HOST}" --expected-origin "<SITE_URL>" \
     --expected-release-id "$RELEASE_ID" --wait-seconds 90
   ```

## Coexistence with GitHub Pages

`.github/workflows/deploy.yml` (`Deploy Pages`) is manual-only (`workflow_dispatch`). Running it continues to build with `actions/configure-pages` (`origin` and `base_path`) and publish to the `github-pages` environment without affecting Azure builds or environments.

If retaining Pages, set its publishing source to **GitHub Actions**. A Pages source configured to publish directly from a branch can still publish on pushes independently of the workflow.

## Adding Another Regional Target

To add a new region (for example, `eastus`):

1. Change the repository Actions variable `AZURE_REGIONS` to `["eastasia", "eastus"]`. No Bicep or workflow edit is needed.
2. Prepare `rg-corhort-website-eastus` and the protected `azure-infra-eastus` environment with its RG-scoped infra identity. Dispatch `Infra Azure` with `target: eastus` to preview and then apply.
3. Grant the existing release identity `Website Contributor` on `cohort-website-eastus`, set repository variable `AZURE_SITE_URL_EASTUS` to its final HTTPS origin, then dispatch `Release Azure` with `target: eastus`. The release environment and OIDC credential stay the same.
