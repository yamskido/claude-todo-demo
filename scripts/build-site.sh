#!/bin/sh
# Vercel build. Until launch the public address shows coming-soon/, and
# previews (which need a Vercel login) show the full site from public/.
# To launch: set LAUNCHED=yes, then publish to production.
set -e
LAUNCHED=no
rm -rf dist && mkdir dist
if [ "$VERCEL_ENV" = production ] && [ "$LAUNCHED" != yes ]; then
  cp -r coming-soon/. public/fonts public/brand marketing/pawnky-teaser.mp4 dist/
else
  cp -r public/. dist/
fi
