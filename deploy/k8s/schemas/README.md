# Kubernetes validation schemas

These strict schemas are copied from the `master-standalone-strict` directory of
[`yannh/kubernetes-json-schema`](https://github.com/yannh/kubernetes-json-schema)
so CI can validate the current manifests without relying on a schema host being
available. The upstream schemas are licensed under Apache-2.0.

The directory contains schemas for the resource kinds currently rendered by
`kubectl kustomize deploy/k8s`. Add the matching upstream schema here when a new
kind or API version is added.
