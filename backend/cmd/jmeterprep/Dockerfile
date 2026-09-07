# One-off ops image: seeds real Postgres users + wallets, mints signed access
# tokens with the live app's own JWT_SECRET, and pre-arms booking/payment
# tokens + beacon proofs so a JMeter run can hit /bookings directly at scale
# without paying per-virtual-user login/arm round-trips.
#
# Not part of the production image (see repo-root Dockerfile) -- this exists
# only to be run once, ad hoc, as an ECS run-task job inside the same VPC/SG
# as the app (for Postgres reachability), with its CSV output uploaded to S3
# since the task itself is ephemeral.
FROM golang:1.25-alpine AS build

WORKDIR /src/backend

COPY backend/go.mod backend/go.sum* ./
RUN go mod download

COPY backend/ ./

RUN CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o /out/jmeterprep ./cmd/jmeterprep
RUN CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o /out/migrate ./cmd/migrate

FROM public.ecr.aws/aws-cli/aws-cli:2.17.62

COPY --from=build /out/jmeterprep /usr/local/bin/jmeterprep
COPY --from=build /out/migrate /usr/local/bin/migrate
COPY backend/testdata /app/testdata
COPY deploy/init/postgres/01-seed.sql /app/init/01-seed.sql

WORKDIR /app
ENTRYPOINT ["/bin/sh", "-c"]
