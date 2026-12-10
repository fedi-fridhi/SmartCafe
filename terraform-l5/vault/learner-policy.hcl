# KV v2 read-only policy; operator refreshes the short-lived Learner Lab session.
path "secret/data/smartcafe/learner" {
  capabilities = ["read"]
}
