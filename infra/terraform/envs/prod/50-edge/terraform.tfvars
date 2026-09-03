# certificate_arn must be set — see prod.auto.tfvars.example
enable_waf = true

# Deliberately high. Shared NATs — offices, hostels, mobile carriers — put many
# genuine users behind one address, and blocking them reproduces exactly the
# unfairness this system exists to remove. Bot defence is in the application.
waf_rate_limit = 20000
