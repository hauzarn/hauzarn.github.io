// What to tell Mohau when GitHub refuses a repo. Every failure stops the
// build, so the live site keeps its last good version, and the log says
// exactly what to fix.
export function failureHint(status) {
  if (status === 401) return 'the token has expired or was revoked. Generate a new one and paste it into the PORTFOLIO_TOKEN secret.';
  if (status === 404) return "the token cannot see this repo. Add it to the token's repository list, with Metadata set to Read-only.";
  if (status === 403 || status === 429) return 'GitHub refused or rate-limited the request. Re-run the workflow later.';
  return 'GitHub returned an error. Re-run the workflow later.';
}
