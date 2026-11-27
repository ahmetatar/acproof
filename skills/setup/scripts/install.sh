#!/usr/bin/env bash
# Installs or upgrades the feature workflow in the current git repo.
# Usage: install.sh <github|azure|none>
# Writes:
#   .feature-workflow/config.env   project settings (kept if it exists)
#   .feature-workflow/bin/         guard + lint (spec, plan), vendored so CI can run them from the base branch
#   .feature-workflow/VERSION      plugin version the bin/ copy came from
#   .github/workflows/feature-workflow.yml  or  pipelines/feature-workflow.yml
# Must run on a workflow branch (default prefix workflow/), since these are workflow files.
set -euo pipefail
. "$(dirname "$0")/../../../scripts/lib.sh"
ci=${1:?usage: install.sh <github|azure|none>}
case "$ci" in github|azure|none) ;; *) fw_die "CI must be github, azure or none, got: '$ci'" ;; esac
root=$(git rev-parse --show-toplevel 2>/dev/null) || fw_die "not inside a git repository"
cd "$root"

dest=.feature-workflow
if [ -f "$dest/config.env" ]; then
  FW_CONFIG="$dest/config.env" fw_load_config
else
  FW_CONFIG="$FW_HOME/skills/setup/templates/config.env" fw_load_config
fi
branch=$(fw_current_branch)
case "$branch" in
  "$FW_WORKFLOW_PREFIX"?*) ;;
  *) fw_die "run this on a workflow branch, e.g.: git switch -c ${FW_WORKFLOW_PREFIX}install-feature-workflow" ;;
esac

mkdir -p "$dest/bin"
[ -f "$dest/config.env" ] || cp "$FW_HOME/skills/setup/templates/config.env" "$dest/config.env"
cp "$FW_HOME/scripts/lib.sh" "$FW_HOME/scripts/guard-pr.sh" "$FW_HOME/scripts/lint-spec.sh" "$FW_HOME/scripts/lint-plan.sh" "$dest/bin/"
sed -n 's/.*"version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$FW_HOME/.claude-plugin/plugin.json" | head -1 > "$dest/VERSION"

case "$ci" in
  github) mkdir -p .github/workflows && cp "$FW_HOME/skills/setup/templates/ci/github.yml" .github/workflows/feature-workflow.yml ;;
  azure)  mkdir -p pipelines && cp "$FW_HOME/skills/setup/templates/ci/azure.yml" pipelines/feature-workflow.yml ;;
esac

echo "Installed feature workflow $(cat "$dest/VERSION") into $root ($ci CI)."
echo
echo "Required reviewers (GitHub: .github/CODEOWNERS; Azure: automatically included reviewers):"
echo "  /$FW_FEATURES_DIR/   <spec owners>"
for p in $FW_WORKFLOW_PATHS; do echo "  /$p   <workflow owners>"; done
echo
echo "Next: review $dest/config.env, commit, open a PR $branch → $FW_BASE_BRANCH, then set the branch protection (see README)."
