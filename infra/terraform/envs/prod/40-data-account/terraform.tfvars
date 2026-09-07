# The account plane is NOT on the booking path — a signed token carries
# identity, so both of these can be down at 10:00 and bookings still commit.
# Multi-AZ is here because losing logins during a window is its own outage.
multi_az            = true
db_instance_class   = "db.r6g.xlarge"
db_max_connections  = 2000
redis_node_type     = "cache.r7g.large"
redis_replica_count = 2
