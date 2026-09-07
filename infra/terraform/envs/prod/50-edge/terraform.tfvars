# certificate_arn left unset (defaults to "") for now — HTTP-only against the
# ALB's AWS-provided DNS name. Set it once a real domain + ACM cert exist.
enable_waf = true

# Deliberately high. Shared NATs — offices, hostels, mobile carriers — put many
# genuine users behind one address, and blocking them reproduces exactly the
# unfairness this system exists to remove. Bot defence is in the application.
waf_rate_limit = 20000
