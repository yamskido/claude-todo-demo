#!/bin/sh
# Vercel build. LAUNCHED=yes puts the full site from public/ on the public
# address; LAUNCHED=no puts coming-soon/ there. Previews always show the full site.
set -e
LAUNCHED=yes
rm -rf dist && mkdir dist
if [ "$VERCEL_ENV" = production ] && [ "$LAUNCHED" != yes ]; then
  cp -r coming-soon/. public/fonts public/brand marketing/pawnky-teaser.mp4 dist/
else
  cp -r public/. dist/
fi
