#!/usr/bin/env bash
set -euo pipefail

root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
source_dir="$root/adhd-whip"
config="${XDG_CONFIG_HOME:-$HOME/.config}/opencode"
plugins="$config/plugins"
destination="$plugins/adhd-whip"

for file in package.json gui-bundle.cjs; do
  if [[ ! -f "$source_dir/$file" ]]; then
    printf 'Missing adhd-whip/%s. Extract the entire repository ZIP before running this script.\n' "$file" >&2
    exit 1
  fi
done

mkdir -p -- "$plugins"
if [[ -e "$destination" || -L "$destination" ]]; then
  if cmp -s -- "$source_dir/package.json" "$destination/package.json" &&
     cmp -s -- "$source_dir/gui-bundle.cjs" "$destination/gui-bundle.cjs"; then
    printf 'ADHD Whip is already installed at %s.\n' "$destination"
    exit 0
  fi
  printf 'A different copy already exists at %s. Move it out of the plugins folder and run this script again.\n' "$destination" >&2
  exit 1
fi

staging=$(mktemp -d -- "$config/.adhd-whip-install-XXXXXXXX")
trap 'if [[ -d "$staging" ]]; then rm -r -- "$staging"; fi' EXIT
cp -- "$source_dir/package.json" "$source_dir/gui-bundle.cjs" "$root/LICENSE" "$staging/"
mv -nT -- "$staging" "$destination"
if [[ -d "$staging" ]]; then
  printf 'Another installation created %s. Run the script again to check it.\n' "$destination" >&2
  exit 1
fi

printf 'ADHD Whip installed at %s. Open OpenCode Desktop and press F8 to try it.\n' "$destination"
