# Deployment

## Environment

| Item | Value |
|------|-------|
| URL | https://docs.closm.llc |
| Branch | `main` |

---

## Deploy Commands

```bash
# Deploy (push to main triggers auto-deploy)
git push origin main

# Check status
gh run list --repo CLOSM-org/closm-docs --limit 1

# View logs
gh run view <run-id> --log
```

---

## AWS Resources

IDs are not written in this public repository. Look them up when a command needs one:

```bash
DISTRIBUTION_ID=$(aws cloudfront list-distributions \
  --query "DistributionList.Items[?Aliases.Items && contains(Aliases.Items, 'docs.closm.llc')].Id" --output text)
```

| Resource | Name | Definition |
|----------|------|------------|
| CloudFront Function | `closm-docs-url-rewrite` | `infrastructure/cloudfront/url-rewrite.js` |
| Response headers policy | `closm-docs-security-headers` | `infrastructure/cloudfront/response-headers-policy.json` |
| S3 bucket policy | - | `infrastructure/s3/bucket-policy.json` |
| Deploy role | `closm-docs-deploy` | `infrastructure/iam/deploy-policy.json`, `deploy-trust-policy.json` |

Replace the `<...>` placeholders in the JSON files before applying them. These files are not applied automatically.

---

## CI/CD Pipeline

| Workflow | Trigger | What it does |
|----------|---------|--------------|
| `.github/workflows/ci.yml` | Pull request | `pnpm test`, `pnpm check`, `pnpm build` |
| `.github/workflows/deploy.yml` | Push to `main` | Build and deploy, one run at a time |

```mermaid
flowchart LR
    A["Push to main"] --> B["pnpm build"]
    B --> C["Upload _astro/"]
    C --> D["Upload the rest"]
    D --> E["Delete old files"]
    E --> F["CloudFront invalidation"]
```

| Files | Cache-Control |
|-------|---------------|
| `_astro/*` (content hash in the name) | `public, max-age=31536000, immutable` |
| Everything else (HTML, `pagefind/*`, `favicon.svg`, ...) | `public, max-age=0, must-revalidate` |

---

## GitHub Secrets

The workflow signs in to AWS with GitHub OIDC (`id-token: write`). There are no access keys. Only the `main` branch of this repository can assume the deploy role.

| Secret | Value |
|--------|-------|
| `AWS_DEPLOY_ROLE_ARN` | ARN of the deploy role |
| `AWS_REGION` | Region of the S3 bucket |
| `AWS_S3_BUCKET_NAME` | S3 bucket name |
| `CLOUDFRONT_DISTRIBUTION_ID` | CloudFront distribution ID |

---

## CloudFront Function

**Name**: `closm-docs-url-rewrite`
**Source**: `infrastructure/cloudfront/url-rewrite.js`

- `/i/intro/` → serves `/i/intro/index.html`
- `/i/intro` → 301 to `/i/intro/` (query string kept)

### Update Procedure

```bash
# Get current ETag
ETAG=$(aws cloudfront describe-function --name closm-docs-url-rewrite --query 'ETag' --output text)

# Update
aws cloudfront update-function \
  --name closm-docs-url-rewrite \
  --function-config Comment="URL rewrite for static site",Runtime=cloudfront-js-2.0 \
  --function-code fileb://infrastructure/cloudfront/url-rewrite.js \
  --if-match $ETAG

# Test before publishing (expect statusCode 301 and location .../i/intro/?a=1)
ETAG=$(aws cloudfront describe-function --name closm-docs-url-rewrite --query 'ETag' --output text)
echo '{"version":"1.0","context":{"eventType":"viewer-request"},"viewer":{"ip":"198.51.100.11"},"request":{"method":"GET","uri":"/i/intro","querystring":{"a":{"value":"1"}},"headers":{"host":{"value":"docs.closm.llc"}},"cookies":{}}}' > /tmp/event.json
aws cloudfront test-function \
  --name closm-docs-url-rewrite \
  --if-match $ETAG \
  --stage DEVELOPMENT \
  --event-object fileb:///tmp/event.json

# Publish
ETAG=$(aws cloudfront describe-function --name closm-docs-url-rewrite --query 'ETag' --output text)
aws cloudfront publish-function --name closm-docs-url-rewrite --if-match $ETAG
```

---

## Security Headers

**Source**: `infrastructure/cloudfront/response-headers-policy.json`

The CSP allows `'unsafe-inline'` because Starlight puts inline scripts and styles in every page, and `'wasm-unsafe-eval'` because Pagefind search runs on WebAssembly. Add a host here when a page starts to load something from another site.

### First Setup

```bash
# Create the policy
POLICY_ID=$(aws cloudfront create-response-headers-policy \
  --response-headers-policy-config file://infrastructure/cloudfront/response-headers-policy.json \
  --query 'ResponseHeadersPolicy.Id' --output text)

# Attach it to the distribution (DISTRIBUTION_ID: see "AWS Resources")
aws cloudfront get-distribution-config --id $DISTRIBUTION_ID > /tmp/dist.json
ETAG=$(jq -r '.ETag' /tmp/dist.json)
jq --arg id "$POLICY_ID" '.DistributionConfig | .DefaultCacheBehavior.ResponseHeadersPolicyId = $id' /tmp/dist.json > /tmp/dist-new.json
aws cloudfront update-distribution --id $DISTRIBUTION_ID --if-match $ETAG --distribution-config file:///tmp/dist-new.json

# Check
curl -sI https://docs.closm.llc/ | grep -iE 'strict-transport|content-security|x-frame|x-content|referrer'
```

To undo, run the attach step again with the `ResponseHeadersPolicyId` key removed (`jq '.DistributionConfig | del(.DefaultCacheBehavior.ResponseHeadersPolicyId)'`).

### Update Procedure

```bash
POLICY_ID=$(aws cloudfront list-response-headers-policies --type custom \
  --query "ResponseHeadersPolicyList.Items[?ResponseHeadersPolicy.ResponseHeadersPolicyConfig.Name=='closm-docs-security-headers'].ResponseHeadersPolicy.Id" --output text)
ETAG=$(aws cloudfront get-response-headers-policy --id $POLICY_ID --query 'ETag' --output text)

aws cloudfront update-response-headers-policy \
  --id $POLICY_ID \
  --if-match $ETAG \
  --response-headers-policy-config file://infrastructure/cloudfront/response-headers-policy.json
```

---

## Troubleshooting

### Deploy Failed

```bash
# Check failed logs
gh run view <run-id> --log-failed

# Common issues:
# - AWS sign-in or permission denied → Check the closm-docs-deploy role
# - S3 bucket not found → Verify AWS_S3_BUCKET_NAME secret
```

### 403 Forbidden

```bash
# Verify S3 bucket policy allows CloudFront OAC
aws s3api get-bucket-policy --bucket <BUCKET_NAME> --query 'Policy' --output text | jq .
```

### Cache Not Updating

```bash
# Manual invalidation
aws cloudfront create-invalidation \
  --distribution-id $DISTRIBUTION_ID \
  --paths "/*"
```

---

## Initial Setup

For new deployments, see [infrastructure/](../../infrastructure/) for policy templates.

### Checklist

- [ ] S3 bucket created with public access blocked
- [ ] CloudFront OAC created
- [ ] CloudFront Function created and published
- [ ] Response headers policy created
- [ ] CloudFront Distribution created with OAC, Function and response headers policy
- [ ] S3 bucket policy applied
- [ ] Route53 A record created
- [ ] GitHub Secrets configured
- [ ] Deploy role created with the trust policy and the deploy policy
