#!/usr/bin/env bash
# Provision two Cognito test users for integration tests (3.10 / 7.11 / 9.6).
# Sandbox/dev only — creates test data in the sandbox user pool. Idempotent.
set -euo pipefail
cd "$(dirname "$0")/../.."

POOL=$(python3 -c "import json;print(json.load(open('amplify_outputs.json'))['auth']['user_pool_id'])")
REGION=$(python3 -c "import json;print(json.load(open('amplify_outputs.json'))['auth']['aws_region'])")
PW='TestPass123!'   # meets default Amplify policy: upper/lower/digit/symbol/>=8

echo "Pool: $POOL  Region: $REGION"
for U in skillstudio-test-a@example.com skillstudio-test-b@example.com; do
  aws cognito-idp admin-create-user \
    --user-pool-id "$POOL" --region "$REGION" \
    --username "$U" --message-action SUPPRESS \
    --user-attributes Name=email,Value="$U" Name=email_verified,Value=true \
    >/dev/null 2>&1 && echo "created $U" || echo "$U exists (ok)"
  aws cognito-idp admin-set-user-password \
    --user-pool-id "$POOL" --region "$REGION" \
    --username "$U" --password "$PW" --permanent
  echo "password set (permanent) for $U"
done
echo "Done. Users: skillstudio-test-a@example.com / skillstudio-test-b@example.com  pw=$PW"
