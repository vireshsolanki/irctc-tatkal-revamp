# Sized for the 10:00 cliff. A new on-demand table starts near 4,000 WCU/s and
# AWS throttles past double the previous peak within 30 minutes — Tatkal goes
# from idle to national stampede in one second, so this must be pre-warmed.
warm_read_units  = 40000
warm_write_units = 20000
