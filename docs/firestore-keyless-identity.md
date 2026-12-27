# Keyless Google Cloud identity for staging — setup candidate

Do not execute on a different project, link billing, create a private service
account key, or enable a public route. The Cloudflare GCP federated credentials
binding is a Beta feature whose availability and plan must be confirmed.
Use only owner-authorized GCP IAM tools. These are documented setup steps,
not evidence the IAM binding is live.

## Read-only MCP gateway (Cloudflare Workers)

Obtain actual `PROJECT_ID`, numeric `PROJECT_NUMBER`, `ACCOUNT_ID` and
immutable `WORKER_ID` from authorized consoles. The Worker should be deployed
inert with routes disabled first. Check that IAM and STS APIs can be used
without enabling billing. The pool/provider should be dedicated to this
Worker. Use direct federation rather than service account impersonation:

```sh
gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)'
# after owner grants, verify Spark still unlinked
gcloud iam workload-identity-pools create thuyen-workers --project="$PROJECT_ID" --location=global --display-name="Thuyen staging Worker"
gcloud iam workload-identity-pools providers create-oidc cloudflare --project="$PROJECT_ID" --location=global --workload-identity-pool=thuyen-workers --display-name="Exact staging Worker" --issuer-uri="https://oidc.cloudflare.com/accounts/$ACCOUNT_ID/federated" --attribute-mapping="google.subject=assertion.sub" --attribute-condition="assertion.sub == 'worker:$WORKER_ID' && assertion.execution == 'deployed'"
gcloud projects add-iam-policy-binding "$PROJECT_ID" --member="principal://iam.googleapis.com/projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/thuyen-workers/subject/worker:$WORKER_ID" --role=roles/datastore.viewer
```

The Worker binding `FIRESTORE_GCP` uses provider `gcp`, workload identity
provider `projects/<PROJECT_NUMBER>/locations/global/workloadIdentityPools/thuyen-workers/providers/cloudflare`,
and scope `https://www.googleapis.com/auth/datastore`. No secret key, no
service account field, no caller bearer token forwarded, no general data
access or database writes. It must be bound to the exact deployed Worker,
never a preview. Public routes remain disabled until valid and negative
tests complete. The actual OAuth authorization server is separate; see
[OAuth gateway](cloud-oauth-gateway.md).

## External worker CLI (separate write identity)

A separate dedicated service account in exactly the Firebase project is
needed for the owner-approved one-tick processor. The operator identity
must be explicitly allowed to impersonate that account, and the account
receives minimal Firestore document access (review custom IAM role or
`roles/datastore.user` on this isolated staging only). The read gateway
must **never** receive this role. Use keyless gcloud impersonation:
`gcloud auth print-access-token --impersonate-service-account=<approved account>`.
The code validates the target project and service account email, keeps token
only in process memory, and never logs raw output or writes a key. Live
impersonation is not tested. The external worker must be authorized on a
suitable host with installed Google Cloud CLI; never use personal Owner
credentials directly as service credential.

References: [Cloudflare official GCP credential binding](https://developers.cloudflare.com/workers/configuration/federated-credentials/google-cloud/),
[Firestore IAM](https://cloud.google.com/firestore/docs/security/iam),
[Service account impersonation](https://cloud.google.com/iam/docs/service-account-impersonation).
