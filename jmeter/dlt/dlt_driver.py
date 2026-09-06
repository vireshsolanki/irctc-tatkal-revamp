#!/usr/bin/env python3
"""Drive AWS Distributed Load Testing (DLT) end-to-end from the CLI.

Reverse-engineered from the deployed solution's own api-services Lambda
(source/api-services/lib/scenarios/index.js, via the Zod validation schema at
line ~41424 of the bundled index.js) rather than assumed from documentation
prose, since the docs describe behaviour but not the exact JSON contract.

API Gateway on this stack uses AWS_IAM authorization (SigV4), not a Cognito
bearer token -- confirmed by a 200 on /regions once requests were signed with
this account's own credentials rather than the Cognito Identity Pool dance.

Usage:
    python3 dlt_driver.py create  --script tatkal-booking.jmx --name booking-medium \
        --task-count 20 --concurrency 2500 --ramp-up 2m --hold-for 5m \
        --journeys-file journeys-medium.csv
    python3 dlt_driver.py run     --test-id <id>
    python3 dlt_driver.py status  --test-id <id> --run-id <runId>
    python3 dlt_driver.py results --test-id <id> --run-id <runId> --out report.json
"""
import argparse, json, sys, time, uuid, pathlib, zipfile
import boto3, requests
from botocore.auth import SigV4Auth
from botocore.awsrequest import AWSRequest

REGION = "ap-south-1"
# Re-created 2026-09-06 after the earlier stack was torn down mid-session
# (see docs/10-production-readiness.md) -- these are fresh resource names,
# not the same as the original deployment.
API = "https://w6jxujs4d4.execute-api.ap-south-1.amazonaws.com/prod"
SCENARIOS_BUCKET = "dlt-tatkal-dlttestrunnerstoragedltscenariosbucketa-0cszejfffwzs"
SCENARIOS_TABLE = "dlt-tatkal-DLTTestRunnerStorageDLTScenariosTableAB6F5C2A-16J775WKJNZST"
SESSION = boto3.Session(profile_name="hackathon", region_name=REGION)


def call(method, path, body=None):
    url = API.rstrip("/") + path
    data = json.dumps(body) if body is not None else None
    req = AWSRequest(method=method, url=url, data=data)
    if data is not None:
        req.headers["Content-Type"] = "application/json"
    creds = SESSION.get_credentials().get_frozen_credentials()
    SigV4Auth(creds, "execute-api", REGION).add_auth(req)
    prepped = req.prepare()
    resp = requests.request(method, prepped.url, headers=dict(prepped.headers), data=data, timeout=60)
    if resp.status_code >= 400:
        raise SystemExit(f"{method} {path} -> {resp.status_code}: {resp.text[:2000]}")
    return resp.json() if resp.text else {}


def upload_script_and_data(test_id, script_path, data_files, test_type="jmeter"):
    """Package the jmx plus its CSV data into a zip and upload it to the
    exact key the ECS container's own entrypoint (load-test.sh) expects.

    Confirmed by reading load-test.sh from the solution's own repo
    (aws-solutions/distributed-load-testing-on-aws, deployment/ecr/
    distributed-load-testing-on-aws-load-tester/load-test.sh) after the first
    real smoke-test run failed at the container with:
        fatal error: ... (404) ... Key "public/test-scenarios/jmeter/<testId>.jmx"
        does not exist
    fileType="script" only ever downloads a single file named
    "<testId>.<ext>" -- no room for a second data file. fileType="zip"
    downloads "<testId>.zip", unzips it into the task's working directory,
    and leaves relative-path references intact as long as the archive's
    internal filenames match what testScenario.scenarios.<name>.script says.

    The (single) CSV data file is always renamed to "bookings.csv" inside the
    archive, regardless of its original name. A real run proved DLT's
    "jmeter-properties" execution field does NOT reach the JMX as a JMeter
    property -- ${__P(data_file,...)} kept resolving to its hardcoded default
    even with an override set, so tatkal-bookings.jmx hardcodes the same
    "bookings.csv" filename rather than relying on that indirection. One DLT
    test = one already-selected CSV; there is no need to parameterize it.
    """
    s3 = SESSION.client("s3")
    script_name = pathlib.Path(script_path).name
    zip_path = pathlib.Path(f"/tmp/{test_id}.zip")
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.write(script_path, arcname=script_name)
        for i, f in enumerate(data_files):
            arcname = "bookings.csv" if i == 0 else pathlib.Path(f).name
            zf.write(f, arcname=arcname)
    key = f"public/test-scenarios/{test_type}/{test_id}.zip"
    s3.upload_file(str(zip_path), SCENARIOS_BUCKET, key)
    print(f"uploaded {zip_path} -> s3://{SCENARIOS_BUCKET}/{key}")
    zip_path.unlink()
    return script_name


def cmd_create(args):
    test_id = args.test_id or f"tatkal-{uuid.uuid4().hex[:10]}"
    data_files = [args.journeys_file] if args.journeys_file else []
    script_name = upload_script_and_data(test_id, args.script, data_files)

    regions = call("GET", "/regions")["regions"]
    region_cfg = next(r for r in regions if r["region"] == REGION)
    available = call("GET", "/vCPUDetails")[REGION]
    available_tasks = (available["vCPULimit"] - available["vCPUsInUse"]) // available["vCPUsPerTask"]
    if args.task_count > available_tasks:
        print(f"WARNING: requested taskCount={args.task_count} exceeds live headroom "
              f"({available_tasks} tasks free at {available['vCPUsPerTask']} vCPU/task, "
              f"{available['vCPULimit']} total, {available['vCPUsInUse']} in use). "
              f"The API will reject this at run time if it's still true then.")

    body = {
        "testId": test_id,
        "testName": args.name,
        "testDescription": args.description or f"Tatkal 50k-concurrency proof: {args.name}",
        "testType": "jmeter",
        "fileType": "zip",
        "testTaskConfigs": [{"region": REGION, "taskCount": args.task_count, "concurrency": args.concurrency}],
        "testScenario": {
            "execution": [{
                "executor": "jmeter",
                "concurrency": args.concurrency,
                "ramp-up": args.ramp_up,
                "hold-for": args.hold_for,
                "scenario": "tatkal",
            }],
            "scenarios": {
                "tatkal": {"script": script_name}
            },
        },
        "regionalTaskDetails": {REGION: {"dltAvailableTasks": region_cfg.get("dltAvailableTasks", available_tasks)}},
        "showLive": True,
    }
    if args.jmeter_properties:
        # e.g. "host=<alb-dns>,journeysFile=journeys-medium.csv"
        props = dict(kv.split("=", 1) for kv in args.jmeter_properties.split(","))
        body["testScenario"]["execution"][0]["jmeter-properties"] = " ".join(f"-J{k}={v}" for k, v in props.items())

    result = call("POST", "/scenarios", body)
    print(json.dumps({"testId": test_id, "created": result}, indent=1))
    return test_id


def cmd_run(args):
    # A "Run Now" is just POST /scenarios again with NO scheduleStep at all.
    # Confirmed by reading createTest() in the deployed Lambda: it calls
    # startStepFunctionExecution() unconditionally whenever scheduleStep is
    # absent and saveOnly is not set -- true whether testId is new (create)
    # or already exists (update), and confirmed for real by
    # `aws stepfunctions list-executions`, which showed the original bare
    # `create` call (no scheduleStep at all) had already started and run an
    # execution to completion on its own.
    #
    # scheduleStep="start" is a DIFFERENT thing -- activating a previously
    # *scheduled* (future/recurring) test -- and requires cronValue or
    # scheduleDate+scheduleTime, which is why it 400'd with "Missing
    # cronValue, scheduleDate and ScheduleTime" when tried here.
    existing = call("GET", f"/scenarios/{args.test_id}")
    scenario = json.loads(existing["testScenario"]) if isinstance(existing.get("testScenario"), str) else existing["testScenario"]
    body = {
        "testId": args.test_id,
        "testName": existing["testName"],
        "testDescription": existing["testDescription"],
        "testType": existing["testType"],
        "fileType": existing["fileType"],
        "testTaskConfigs": existing["testTaskConfigs"],
        "testScenario": scenario,
        "regionalTaskDetails": {REGION: {"dltAvailableTasks": 9999}},
    }
    result = call("POST", "/scenarios", body)
    print(json.dumps(result, indent=1))


def cmd_status(args):
    result = call("GET", f"/scenarios/{args.test_id}/testruns/{args.run_id}")
    status = result.get("status", result.get("Item", {}).get("status"))
    print(f"status: {status}")
    print(json.dumps(result, indent=1)[:3000])
    return status


def cmd_watch(args):
    """Poll status until the run reaches a terminal state."""
    terminal = {"complete", "failed", "cancelled"}
    while True:
        result = call("GET", f"/scenarios/{args.test_id}/testruns/{args.run_id}")
        status = str(result.get("status", result.get("Item", {}).get("status", ""))).lower()
        print(f"[{time.strftime('%H:%M:%S')}] status={status}")
        if status in terminal:
            print(json.dumps(result, indent=1))
            return result
        time.sleep(15)


def cmd_results(args):
    result = call("GET", f"/scenarios/{args.test_id}/testruns/{args.run_id}")
    pathlib.Path(args.out).write_text(json.dumps(result, indent=1))
    print(f"wrote {args.out}")

    # Also pull the raw per-task result files DLT stored in S3, for the
    # underlying request-level detail the aggregate summary rolls up from.
    s3 = SESSION.client("s3")
    prefix = f"test-scenarios/{args.test_id}/results/"
    raw_dir = pathlib.Path(args.out).with_suffix("") .as_posix() + "-raw"
    pathlib.Path(raw_dir).mkdir(parents=True, exist_ok=True)
    paginator = s3.get_paginator("list_objects_v2")
    n = 0
    for page in paginator.paginate(Bucket=SCENARIOS_BUCKET, Prefix=prefix):
        for obj in page.get("Contents", []):
            local = pathlib.Path(raw_dir) / pathlib.Path(obj["Key"]).name
            s3.download_file(SCENARIOS_BUCKET, obj["Key"], str(local))
            n += 1
    print(f"downloaded {n} raw result file(s) to {raw_dir}/")


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest="cmd", required=True)

    c = sub.add_parser("create")
    c.add_argument("--script", required=True)
    c.add_argument("--journeys-file", default=None)
    c.add_argument("--name", required=True)
    c.add_argument("--description", default=None)
    c.add_argument("--test-id", default=None)
    c.add_argument("--task-count", type=int, required=True)
    c.add_argument("--concurrency", type=int, required=True)
    c.add_argument("--ramp-up", default="1m")
    c.add_argument("--hold-for", default="3m")
    c.add_argument("--jmeter-properties", default=None, help="comma-separated k=v pairs, e.g. host=...,journeysFile=...")
    c.set_defaults(func=cmd_create)

    r = sub.add_parser("run")
    r.add_argument("--test-id", required=True)
    r.set_defaults(func=cmd_run)

    s = sub.add_parser("status")
    s.add_argument("--test-id", required=True)
    s.add_argument("--run-id", required=True)
    s.set_defaults(func=cmd_status)

    w = sub.add_parser("watch")
    w.add_argument("--test-id", required=True)
    w.add_argument("--run-id", required=True)
    w.set_defaults(func=cmd_watch)

    o = sub.add_parser("results")
    o.add_argument("--test-id", required=True)
    o.add_argument("--run-id", required=True)
    o.add_argument("--out", required=True)
    o.set_defaults(func=cmd_results)

    args = p.parse_args()
    args.func(args)
