# Shared backend config. Each layer supplies its own `key` in backend.tf, so
# every layer gets its own state file and its own lock.
#
#   terraform init -backend-config=../backend.hcl
#
# Values come from `terraform output` in ../../bootstrap.
bucket       = "tatkal-tfstate-CHANGEME-ap-south-1"
region       = "ap-south-1"
dynamodb_table = "tatkal-tfstate-locks"
encrypt      = true
