# Kubernetes manifests

This directory contains the Kubernetes manifests applied by
[`.github/workflows/deploy_k8s.yaml`](../../.github/workflows/deploy_k8s.yaml)
when a work targets the [`@ever-works/k8s-plugin`](https://github.com/ever-works/ever-works/tree/develop/packages/plugins/k8s).

The manifests use plain `${VAR}` placeholders that the workflow substitutes
with `envsubst` before piping into `kubectl apply`. This avoids a Helm/
Kustomize dependency on the runner — the workflow is the only consumer.

## Files

| File              | Always applied? | Notes                                                           |
| ----------------- | --------------- | --------------------------------------------------------------- |
| `deployment.yaml` | yes             | Single Deployment, ports 3000 → 80, rolling update, probes.     |
| `service.yaml`    | yes             | ClusterIP service. External access requires an Ingress.         |
| `ingress.yaml`    | only when `K8S_INGRESS_HOST` is set | networking.k8s.io/v1; nginx/traefik/generic strategies. |
| `pull-secret.yaml`| only for private registries (Docker Hub, generic) | dockerconfigjson Secret. |

## Cluster access

| Secret               | Use |
| -------------------- | --- |
| `K8S_TOKEN`          | The kubeconfig. Required: the workflow stops before the image build when it is not set. |
| `K8S_KUBE_CONTEXT`   | Optional context to use (`kubectl config use-context`); unset = the kubeconfig's current-context. Clearing the context in the platform may leave the old secret in place: delete it here too. |
| `K8S_CLUSTER_SOURCE` | Set by the platform. `custom-kubeconfig` = your own cluster, deployed by this workflow. Any other value means a platform-managed cluster, which the platform deploys itself: the workflow stops before the build. Unset = a repository set up by hand. |

## Image registry

The workflow pushes the image to the registry the `K8S_REGISTRY_KIND` secret
names (`github`, the default, with the workflow's own token; `dockerhub` or
`generic` with the secrets below) and, unless `K8S_REGISTRY_VISIBILITY` is
`public` on GHCR, writes the `<repo>-pull` image-pull secret from these:

| Secret                     | Use |
| -------------------------- | --- |
| `REGISTRY_SERVER`          | The registry host (`generic` only). |
| `REGISTRY_USERNAME`        | The login (on Docker Hub / `generic` also the image namespace); for GHCR the owner of a classic token in `REGISTRY_PASSWORD` (unset = the account that ran the workflow). |
| `REGISTRY_PASSWORD`        | The registry password or token; for GHCR a classic token with `read:packages`. |
| `REGISTRY_GHCR_READ_TOKEN` | A GHCR token with `read:packages`, for the pull secret when `REGISTRY_PASSWORD` is unset. GHCR refuses fine-grained tokens (`github_pat_...`), so the workflow skips one with a warning. Without a usable token the pull secret holds the workflow's own token, which expires after the run. |

On a site Ever Works deploys to Kubernetes, Ever Works writes or deletes these
four by the registry kind at each deploy (it leaves them as they are when it
cannot tell the registry), so a value set by hand does not last: set GHCR pull
tokens in its GitHub plugin settings, Docker Hub / `generic` credentials in its
Kubernetes plugin.

Only `environment: production` is deployed: every object is named after the
repository, so another environment would replace the production one.

## Variables substituted by the workflow

| Variable                | Source                        |
| ----------------------- | ----------------------------- |
| `${IMAGE}`              | `docker/build-push-action` output (`<registry>/<owner>/<repo>:<sha>`) |
| `${WORK_SLUG}`          | `${{ github.event.repository.name }}` |
| `${WORK_ID}`            | `${{ secrets.TENANT_ID }}`    |
| `${NAMESPACE}`          | `${{ secrets.K8S_NAMESPACE }}` (defaults to `ever-works`) |
| `${REPLICAS}`           | `${{ secrets.K8S_REPLICAS }}` (defaults to `1`) |
| `${INGRESS_HOST}`       | `${{ secrets.K8S_INGRESS_HOST }}` |
| `${INGRESS_CLASS}`      | `${{ secrets.K8S_INGRESS_CLASS }}` |
| `${TLS_ISSUER}`         | `${{ secrets.K8S_TLS_ISSUER }}` |
| `${PULL_SECRET_NAME}`   | computed: `${WORK_SLUG}-pull` |

## Labels

All resources carry these labels (matching what `@ever-works/k8s-plugin`
itself emits, so the platform's deploy facade can list / lookup managed
deployments):

```yaml
ever-works.io/managed: "true"
ever-works.io/work-id: "${WORK_ID}"
app.kubernetes.io/name: "${WORK_SLUG}"
app.kubernetes.io/managed-by: ever-works-k8s-plugin
```

The `app.kubernetes.io/managed-by` value matches the SSA field manager
used by the plugin so server-side apply conflicts behave consistently.
