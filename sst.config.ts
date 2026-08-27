/// <reference path="./.sst/platform/config.d.ts" />

const region = process.env.AWS_REGION || "ap-south-1";

export default $config({
  app(input) {
    return {
      name: "tatkal-platform10",
      home: "aws",
      removal: input?.stage === "production" ? "retain" : "remove",
      providers: {
        aws: {
          region,
          profile: process.env.AWS_PROFILE || undefined,
        },
      },
    };
  },
  async run() {
    const vpc = new sst.aws.Vpc("TatkalVpc");
    const cluster = new sst.aws.Cluster("TatkalCluster", { vpc });
    const alb = new sst.aws.Alb("TatkalAlb", {
      vpc,
      listeners: [{ port: 80, protocol: "http" }],
    });

    const api = new sst.aws.Service("TatkalApi", {
      cluster,
      image: {
        context: ".",
        dockerfile: "Dockerfile",
      },
      environment: {
        TATKAL_ADDR: ":8080",
        TATKAL_SEED_DIR: "/app/testdata/trains",
        TATKAL_STORE_DRIVER: process.env.TATKAL_STORE_DRIVER || "dynamodb",
        TATKAL_DDB_TABLE: process.env.TATKAL_DDB_TABLE || "tatkal",
        TATKAL_S3_SNAPSHOT_BUCKET: process.env.TATKAL_S3_SNAPSHOT_BUCKET || "tatkal-snapshots",
        TATKAL_SQS_QUEUE: process.env.TATKAL_SQS_QUEUE || "tatkal-settlement",
        TATKAL_SQS_DLQ: process.env.TATKAL_SQS_DLQ || "tatkal-settlement-dlq",
        TATKAL_SQS_MAX_RECEIVE: process.env.TATKAL_SQS_MAX_RECEIVE || "5",
        TOKEN_SIGNING_KEY: process.env.TOKEN_SIGNING_KEY || "change-me",
        PAYMENT_SIGNING_KEY: process.env.PAYMENT_SIGNING_KEY || "change-me",
        TATKAL_ADMIN_KEY: process.env.TATKAL_ADMIN_KEY || "change-me",
        PAYMENT_LATENCY_MS: process.env.PAYMENT_LATENCY_MS || "3000",
        PAYMENT_FAILURE_RATE: process.env.PAYMENT_FAILURE_RATE || "0",
        DATABASE_URL: process.env.DATABASE_URL || "",
        REDIS_ADDR: process.env.REDIS_ADDR || "",
        JWT_SECRET: process.env.JWT_SECRET || "",
        P10_APP_ORIGIN: process.env.P10_APP_ORIGIN || "",
        TATKAL_WINDOW_FEED_FILE: process.env.TATKAL_WINDOW_FEED_FILE || "/app/testdata/windows/tatkal-window-feed.json",
        AWS_REGION: region,
      },
      loadBalancer: {
        instance: alb,
        rules: [
          { listen: "80/http", forward: "8080/http", conditions: { path: "/api/*" }, priority: 100 },
          { listen: "80/http", forward: "8080/http", conditions: { path: "/auth/*" }, priority: 110 },
          { listen: "80/http", forward: "8080/http", conditions: { path: "/healthz" }, priority: 120 },
        ],
      },
      dev: {
        command: "cd backend && go run ./cmd/tatkal -addr :8080",
      },
    });

    const web = new sst.aws.Service("TatkalWeb", {
      cluster,
      image: {
        context: "./frontend",
        dockerfile: "Dockerfile",
      },
      environment: {
        NODE_ENV: "production",
        PORT: "3000",
        NEXT_PUBLIC_API_BASE: "",
      },
      loadBalancer: {
        instance: alb,
        rules: [
          { listen: "80/http", forward: "3000/http", conditions: { path: "/*" }, priority: 200 },
        ],
      },
      dev: {
        command: "cd frontend && npm run dev",
      },
    });

    return {
      publicUrl: web.url,
      frontendUrl: web.url,
      backendUrl: api.url,
    };
  },
});
