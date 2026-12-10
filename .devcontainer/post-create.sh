#!/bin/sh
# Dev container setup (runs once, when the container is created).
set -e
# Pinned Bun version.
npm install --global bun@1.4.4
# Project install, .env and WXT configuration without a browser (see scripts/setup.sh).
sh scripts/setup.sh --container
