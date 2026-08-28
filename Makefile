# Tatkal allocation engine — developer entrypoints.
# See docs/09-engineering.md §11 for what each target proves.

SHELL       := /bin/bash
BACKEND     := backend
SEED        := testdata/trains-real
ADDR        ?= :19090
URL         ?= http://localhost$(ADDR)
USERS       ?= 20000
POOL        ?= 40
RAMP        ?= 6000
DATA_SRC    ?= /tmp/railways-data

.PHONY: help test bench seed-data run load load-fairness reports clean

help:
	@grep -E '^[a-z-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN{FS=":.*?## "};{printf "  \033[36m%-16s\033[0m %s\n",$$1,$$2}'

test: ## Race-detector test suite
	cd $(BACKEND) && go vet ./... && go test -race ./...

bench: ## Allocation micro-benchmarks (must stay at 0 allocs/op)
	cd $(BACKEND) && go test -run XXX -bench . -benchmem ./internal/alloc/

seed-data: ## Rebuild train profiles from datameet/railways open data
	@mkdir -p $(DATA_SRC)
	@for f in trains.json stations.json schedules.json; do \
	  [ -f $(DATA_SRC)/$$f ] || curl -sL -o $(DATA_SRC)/$$f \
	    https://raw.githubusercontent.com/datameet/railways/master/$$f; done
	python3 deploy/data/generate_trains.py --src $(DATA_SRC) --out $(BACKEND)/$(SEED) --limit 300

run: ## Start the engine on real train data with fairness waves tuned
	cd $(BACKEND) && TATKAL_HACKATHON_MODE=true TATKAL_STORE_DRIVER=memory \
	  TATKAL_ADMIN_KEY=dev-admin TATKAL_WAVE_SIZE=12 TATKAL_WAVE_EVERY_MS=300 \
	  go run ./cmd/tatkal -addr $(ADDR) -seed-dir $(SEED) -order-policy randomised

load: ## Burst load test (make load USERS=20000)
	cd $(BACKEND) && go run ./cmd/loadgen -url $(URL) -users $(USERS) \
	  -trains $(SEED) -train-pool $(POOL) -ramp-ms $(RAMP) \
	  -out ../reports/loadtest-$(USERS).json

load-fairness: ## Contention run for the arrival-vs-randomised comparison
	cd $(BACKEND) && go run ./cmd/loadgen -url $(URL) -users 10000 \
	  -trains $(SEED) -train-pool 6 -ramp-ms 4000 \
	  -out ../reports/loadtest-fairness.json

reports: ## Rebuild the slim summary the showcase app graphs
	python3 deploy/data/summarise_reports.py

clean:
	rm -f reports/loadtest-*.json
