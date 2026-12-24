# Reference machine: the real GNU tools. Pinned to the Debian image psh itself uses.
FROM debian:stable@sha256:3f0347f4b50e7a54a91d1beaf6ce6fa5aec392347da6a9184b5bfe4e1b814538
RUN apt-get update && apt-get install -y --no-install-recommends gawk jq bsdextrautils && rm -rf /var/lib/apt/lists/*
