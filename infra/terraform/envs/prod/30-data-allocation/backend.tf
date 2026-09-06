terraform {
  # Per-layer state. A blast radius the size of one layer, not the estate.
  # Init with:
  #   terraform init -backend-config=../backend.hcl
  backend "s3" {
    key = "prod/30-data-allocation/terraform.tfstate"
  }
}
