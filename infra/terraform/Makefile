# Terraform helpers. Layers are applied in numeric order — dependencies flow
# strictly upward, so skipping one will fail on a missing remote state.

SHELL   := /bin/bash
LAYERS  := 00-network 10-security 20-messaging 30-data-allocation \
           40-data-account 50-edge 60-compute 70-observability
ENV     ?= prod
DIR     := envs/$(ENV)
VARFILE := ../common.tfvars
export TF_PLUGIN_CACHE_DIR ?= $(HOME)/.terraform.d/plugin-cache

.PHONY: help fmt validate init plan apply destroy-layer graph

help:
	@grep -E '^[a-z-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN{FS=":.*?## "};{printf "  \033[36m%-14s\033[0m %s\n",$$1,$$2}'

fmt: ## Format every file
	terraform fmt -recursive .

validate: ## Type-check every layer without touching AWS
	@mkdir -p $$TF_PLUGIN_CACHE_DIR
	@for l in $(LAYERS); do \
	  echo "--- $$l"; \
	  ( cd $(DIR)/$$l && terraform init -backend=false -input=false >/dev/null && terraform validate ) || exit 1; \
	done

init: ## terraform init on every layer, against the shared S3 backend
	@for l in $(LAYERS); do \
	  echo "--- $$l"; \
	  ( cd $(DIR)/$$l && terraform init -backend-config=../backend.hcl -input=false ) || exit 1; \
	done

plan: ## Plan every layer in dependency order
	@for l in $(LAYERS); do \
	  echo "=== $$l"; \
	  ( cd $(DIR)/$$l && terraform plan -var-file=$(VARFILE) -input=false ) || exit 1; \
	done

apply: ## Apply every layer in dependency order (prompts per layer)
	@for l in $(LAYERS); do \
	  echo "=== $$l"; \
	  ( cd $(DIR)/$$l && terraform apply -var-file=$(VARFILE) -input=false ) || exit 1; \
	done

destroy-layer: ## Destroy ONE layer: make destroy-layer LAYER=70-observability
	@test -n "$(LAYER)" || { echo "set LAYER="; exit 1; }
	cd $(DIR)/$(LAYER) && terraform destroy -var-file=$(VARFILE)

graph: ## Dependency graph for one layer
	@test -n "$(LAYER)" || { echo "set LAYER="; exit 1; }
	cd $(DIR)/$(LAYER) && terraform graph | dot -Tsvg > /tmp/$(LAYER).svg && echo "/tmp/$(LAYER).svg"
