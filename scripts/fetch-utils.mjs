export function cachedRepoAfterNotFound(response, repo, cachedRepos) {
  if (response.status !== 404 || !Object.hasOwn(cachedRepos, repo)) return undefined;
  return cachedRepos[repo];
}
