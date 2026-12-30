# Deploying to AWS (one EC2 instance)

[Español](deploy-aws.es.md)

The whole stack runs on one small EC2 instance with Docker Compose: a Caddy proxy with automatic HTTPS, the static frontend, the API,
PostgreSQL, Redis and a Mailpit SMTP sink. Uploaded files go to a private S3 bucket. This is the setup used for the course project; for a
real product the database would move to RDS and mail to SES.

```
browser --HTTPS--> proxy (Caddy, 80/443) --/api/*--> backend:8080 --> postgres, redis, S3
                                         \--other--> web:8080 (static frontend)
```

One origin serves the app and the API, so the browser never makes a cross-origin call.

## What you need

- An AWS account with the free plan. Its project is pinned to one region (here `us-east-2`); do not enable the "advanced features", they
  require a paid plan and remove the spending limit.
- AWS CLI with a profile (`aws configure --profile aca`) for an IAM user that can use EC2 and S3 only.
- Docker on the machine that deploys (the images are built there, not on the server).

## One-time AWS setup

1. S3 bucket, private, with the four public-access blocks on and default encryption.
2. IAM role for the instance (trusted by `ec2.amazonaws.com`) with only list, get, put and delete on that bucket, plus an instance profile
   with the same name. The deploying user needs `iam:PassRole` on that role only.
3. Security group: 80 and 443 open to the internet, 22 only from the administrator's IP (`/32`). Your home IP changes: update the rule when
   SSH stops answering. PostgreSQL and Redis publish no port.
4. SSH key pair, and an instance: Ubuntu 24.04 arm64, `t4g.small`, 20 GB gp3, IMDSv2 required, the instance profile attached.
5. An Elastic IP associated with the instance. The public name is `<ip-with-dashes>.nip.io`, which resolves to that IP and lets Caddy get a
   real Let's Encrypt certificate without buying a domain.

## First deployment

```bash
# 1. Prepare the server (Docker, 2 GB of swap, log rotation). Copy the script and run it as root.
scp backend/deploy/provision-ec2.sh ubuntu@<ip>:/tmp/ && ssh ubuntu@<ip> 'sudo bash /tmp/provision-ec2.sh'

# 2. Create the environment file on the server with generated secrets (it refuses to overwrite an existing one).
scp backend/deploy/gen-env.sh ubuntu@<ip>:/opt/aca-conjunto/
ssh ubuntu@<ip> 'cd /opt/aca-conjunto && bash gen-env.sh <ip-with-dashes>.nip.io <bucket> <first-admin-email>'

# 3. Build the images here, send them and start the stack.
backend/deploy/deploy.sh <ip> <ip-with-dashes>.nip.io
```

On its first start the backend runs the migrations and the seeders. The user seed creates the first administrator from
`FIRST_ADMIN_EMAIL` and `FIRST_ADMIN_PASSWORD` in `.env.production` (see `seeds/user/user.prod.data.ts`) and then turns itself off.

## Demonstration data

```bash
# one demo account per role (admin.demo, porteria.demo, residente.demo) with their own password, run on the server
ssh ubuntu@<ip> 'cd /opt/aca-conjunto && bash create-demo-users.sh'

# apartments, a resident assigned to A-101 and three common areas, through the public API
BASE_URL=https://<host>/api/v1 ADMIN_EMAIL=<email> ADMIN_PASSWORD=<password> python3 backend/deploy/seed-demo-data.py
```

## Publishing a new permission

The catalog seeder (workspaces, actions, permissions and roles) turns itself off after its first run. A release that adds a permission
(for example the log viewer) needs it switched on again, then a backend restart:

```bash
ssh ubuntu@<ip> 'cd /opt/aca-conjunto && set -a && . ./.env.production && set +a && \
  docker compose --env-file .env.production -f compose.prod.yaml exec -T postgres psql -U "$USER_NAME_DB" -d "$NAME_DB" \
  -c "UPDATE system_constants SET status = true WHERE key = '"'"'CATALOG_SEEDERS_ACTIVE'"'"';" && \
  docker compose --env-file .env.production -f compose.prod.yaml restart backend'
```

The seeder is idempotent: it adds what is missing and leaves the rest as it is.

## Updating

Run `deploy.sh` again. Compose recreates only the services whose image changed; the database volume is kept and the new migrations run
when the backend starts.

## Checks

- `curl https://<host>/api/v1/health` answers `{"status":"ok"}`.
- `newman run backend/docs/postman/aca-conjunto.postman_collection.json -e backend/docs/postman/prod.postman_environment.json --env-var "adminPassword=<...>" --env-var "porterPassword=<...>" --env-var "residentPassword=<...>"` passes all 86 requests.
- After `aws ec2 reboot-instances`, every service comes back by itself (`restart: unless-stopped`, Docker enabled at boot).

## Secrets

`.env.production` lives only on the server (mode 600) and is never committed. The IAM role gives the API its S3 access, so there are no
AWS keys on the instance. Mailpit listens on `127.0.0.1:8025` of the server only: read the mail through `ssh -L 8025:localhost:8025`.

## Cleaning up

Terminate the instance, release the Elastic IP, empty and delete the bucket, delete the role, instance profile and security group, and
delete the deploying IAM user with its access keys.

## Update page (maintenance mode)

While you deploy, visitors can see an "updating" page instead of a half-started app. The proxy (Caddy) decides on every request, so switching is instant: no restart and no database involved.

```bash
backend/deploy/maintenance.sh on      # everybody gets the page (HTTP 503) except people with the bypass link
backend/deploy/maintenance.sh link    # prints the private link; opens the app for 12 hours in that browser
backend/deploy/maintenance.sh off     # opens the site to everybody
backend/deploy/maintenance.sh status
```

`deploy.sh` turns the page on before it uploads anything and leaves it on. Test the new version with the bypass link and run `maintenance.sh off` when it is fine. The token is generated on the server (`MAINTENANCE_TOKEN` in `.env.production`); treat the link like a password and never commit it. The page itself is `deploy/maintenance/maintenance.html`.
