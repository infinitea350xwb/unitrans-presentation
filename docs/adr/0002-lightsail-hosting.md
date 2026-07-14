# API (and its node-cron jobs) hosted on AWS Lightsail

The Express API needs an always-on host (see ADR-0001). We considered Render, Fly.io, and several AWS options (Lightsail, EC2, ECS Fargate). We chose AWS Lightsail: a fixed-price simple VM, closest in setup effort to Render/Fly (SSH in, run the Node process with pm2) while keeping everything on AWS. EC2 and Fargate were rejected for this MVP as unnecessary ops overhead (security groups/AMI management, or Docker+ECR+task definitions+load balancer) for a single long-running process.
