# Azure Linux App Service Deployment Runbook

This repository deploys the static Astro site to **Azure Linux App Service** (Premium v3 `P0v3` with a `staging` deployment slot) while keeping **GitHub Pages** available as an independent manual workflow.

Normal pushes to `main` run CI validation only and never write to Azure or GitHub Pages.

## Workflow Topology

| Workflow        | File                                            | Trigger                                   | Azure / Pages Auth                          | Purpose                                                                                                                                      |
| --------------- | ----------------------------------------------- | ----------------------------------------- | ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| CI              | `.github/workflows/ci.yml`                      | PR, push to `main`                        | None                                        | Calls the shared build and validation workflow                                                                                               |
| Reusable Build  | `.github/workflows/reusable-build.yml`          | `workflow_call` only                      | None                                        | Frozen install, format, Astro check, tests, Astro build (`BASE_PATH=/`), ZIP packaging, unzipped runtime smoke, and offline Bicep validation |
| Release Azure   | `.github/workflows/release-azure.yml`           | `workflow_dispatch` only (`main`-guarded) | Delegated to regional release workflow      | Validates `main` + Bicep offline, then fans out across `strategy.matrix.region`                                                              |
| Regional Deploy | `.github/workflows/reusable-release-region.yml` | `workflow_call` only                      | OIDC on protected provision and deploy jobs | Upserts Plan, Web App, and `staging` slot via Bicep, builds and verifies the ZIP, deploys to `staging`, verifies it, swaps, and smokes prod  |
| Deploy Pages    | `.github/workflows/deploy.yml`                  | `workflow_dispatch` only                  | GitHub Pages OIDC                           | Preserves existing GitHub Pages publishing when explicitly triggered                                                                         |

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

### 1. GitHub Environment & Branch Rules

Create **one protected GitHub Environment**, restricted to the `main` branch with required reviewers:

- `cohort-website-release-environment` (shared by `Release Azure` across all regions)

Configure the shared release identity once. Enabled regions live directly in the `strategy.matrix.region` list in [`.github/workflows/release-azure.yml`](../.github/workflows/release-azure.yml) (starting with `eastasia`). Each release fans out across every region in that matrix; no repository variables are needed for regions or the site URL.

Resource names are derived from that region:

- Resource group: `rg-corhort-website-<region>` (keeps the existing `corhort` spelling). It must exist before `Release Azure` runs; the workflow stays scoped to that resource group.
- App Service plan: `asp-cohort-web-<region>`.
- Web App: `cohort-website-<region>`. App Service names must be globally unique.
- Staging slot: `staging`, scoped to its Web App.

For East Asia, these are `rg-corhort-website-eastasia`, `asp-cohort-web-eastasia`, and `cohort-website-eastasia`. GitHub doesn't need variables for resource names.

| Scope                                | Kind                | Name                                                          | Value                                               |
| ------------------------------------ | ------------------- | ------------------------------------------------------------- | --------------------------------------------------- |
| `cohort-website-release-environment` | Secrets             | `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID` | Shared release identity and its target subscription |
| `cohort-website-release-environment` | Variable (optional) | `AZURE_STAGING_SLOT`                                          | Defaults to `staging` for all targets               |

### 2. RBAC Scope & Optional OIDC Bootstrap

Keep RBAC/FIC administration outside regular `Release Azure` runs:

- **Shared release identity (`cohort-website-release-environment`)**: grant `Web Plan Contributor` + `Website Contributor` on each target **existing Resource Group** (`rg-corhort-website-<region>`). That covers Bicep upsert of the App Service plan, Web App, and `staging` slot, as well as ZIP deployment and slot swap. Its federated credential trusts the shared release environment OIDC `sub` claim regardless of the selected region. Do not grant a subscription-wide role.

An optional one-time bootstrap template (`infra/azure/bootstrap/oidc-identity.bicep`) requires permission to create managed identities and assign roles. Pass the exact `githubOidcSubject` emitted by GitHub. The example below uses the [immutable subject format](https://docs.github.com/en/actions/reference/security/oidc#immutable-subject-claims). If you already have a release identity, configure its federated credential and Resource Group roles directly rather than creating another identity.

```bash
# Create the shared release identity with RG-scoped roles on the first region
az deployment group create \
  --resource-group "rg-corhort-website-eastasia" \
  --template-file infra/azure/bootstrap/oidc-identity.bicep \
  --parameters \
    location="eastasia" \
    identityName="id-cohort-web-release" \
    githubOidcSubject="repo:<owner>@<owner-id>/<repo>@<repo-id>:environment:cohort-website-release-environment"
```

Store the deployment's `clientId` and `tenantId` outputs (plus your target subscription ID) as secrets in `cohort-website-release-environment`.

## Operating the Workflow

### Releasing to Azure (`Release Azure`)

1. Open **Actions -> Release Azure -> Run workflow** on `main`.
2. Leave `site_url` empty to use each region's actual production Web App default HTTPS origin, or enter a custom HTTPS origin if the site uses one. CI stays region-neutral and uses its CI-only placeholder.
3. Approve the `cohort-website-release-environment` jobs. For each region in `strategy.matrix.region`, the `provision` job upserts the App Service plan, Web App, and `staging` slot via Bicep and reads the resulting production `defaultHostName`. The shared build runs without Azure credentials.
4. The `deploy` job checks the exact ZIP's SHA-256, rechecks the Azure hostnames, and refuses to deploy if the production hostname changed after provisioning. It then deploys to `staging`, smoke-tests the expected release, swaps, and smoke-tests production.
5. Workflow-level concurrency (`azure-release`) serializes concurrent release runs.

## Rollback & Last-Known-Good (LKG) Recovery

### Option A: Immediate Swap Back (Only While `staging` Is Still Healthy)

After a successful slot swap, `staging` holds the immediately previous production version **only until another deployment writes to `staging`**. Never swap back after a failed deployment has overwritten `staging`.

Before a manual rollback, make sure no release is in progress for the target. Manual CLI commands do not acquire the GitHub Actions concurrency lock.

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

1. Add `- eastus` under `strategy.matrix.region` in `.github/workflows/release-azure.yml`. No Bicep edit is needed.
2. Pre-create `rg-corhort-website-eastus` and grant the existing shared release identity `Web Plan Contributor` + `Website Contributor` on that resource group.
3. Dispatch `Release Azure` on `main`. The matrix rolls out to all configured regions, and Bicep upsert automatically provisions the App Service plan, Web App, and `staging` slot for the new region before deploying the verified ZIP. The release environment and OIDC credential stay the same.
