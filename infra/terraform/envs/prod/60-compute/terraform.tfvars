# image must be set — pin by digest, e.g.
#   image = "123456789012.dkr.ecr.ap-south-1.amazonaws.com/tatkal@sha256:..."

order_policy = "randomised"

# Wave size is tuned against INVENTORY, not traffic. With ~35 Tatkal berths per
# shard, a wave of 128 consumes everything in wave one and randomised ordering
# changes nothing. Measured: winners from the earliest 10% of arrivals went
# 100% -> 85.8% -> 11.4% as this shrank. Ideal is 10%.
wave_size     = 4
wave_every_ms = 200

seed_dir = "/app/testdata/trains-prod"

task_cpu      = "2048"
task_memory   = "4096"
desired_count = 6
min_capacity  = 6
max_capacity  = 120

# Guaranteed on-demand tasks. AWS does NOT substitute on-demand when Spot is
# short, so anything above this floor may simply not exist at 09:55.
on_demand_base = 20
spot_weight    = 0

# UTC. 04:00 UTC = 09:30 IST — 30 minutes before the AC window, so caches warm
# from the S3 snapshot before traffic arrives. 06:15 UTC = 11:45 IST.
scheduled_actions = {
  "window-scale-up" = {
    schedule     = "cron(0 4 * * ? *)"
    min_capacity = 60
    max_capacity = 120
  }
  "window-scale-down" = {
    schedule     = "cron(15 6 * * ? *)"
    min_capacity = 6
    max_capacity = 40
  }
}
