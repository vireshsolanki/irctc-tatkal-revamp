FROM golang:1.25-alpine AS build

WORKDIR /src/backend

COPY backend/go.mod backend/go.sum* ./
RUN go mod download

COPY backend/ ./

RUN CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o /out/tatkal ./cmd/tatkal

FROM gcr.io/distroless/static-debian12:nonroot

WORKDIR /app

COPY --from=build /out/tatkal /app/tatkal
COPY --from=build /src/backend/testdata /app/testdata

ENV TATKAL_ADDR=:8080
ENV TATKAL_SEED_DIR=/app/testdata/trains

EXPOSE 8080

ENTRYPOINT ["/app/tatkal"]
