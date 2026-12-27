# Builds the shell engine from psh's source code. Run it with: npm run engine
# Everything is pinned, so the same files come out on every computer.
FROM rust@sha256:f6c4a35d21dbb3c89d7a8d056c193e94fc09037f2b58dd858b09c39a47dd02d7 AS build
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rustup target add wasm32-unknown-unknown
ARG COMMIT=234d9a999dd82bed91046b018feedb2a2016a123
WORKDIR /psh
RUN git init -q && git fetch -q --depth 1 https://github.com/earendil-works/psh "$COMMIT" && git checkout -q FETCH_HEAD
RUN cargo build -q --locked -p psh-wasm --target wasm32-unknown-unknown --profile wasm --target-dir /out/shell
COPY third-party.sh /
RUN sh /third-party.sh > /THIRD-PARTY

FROM scratch
# Without --chmod, the engine is marked as a program on Linux, and Git sees that as a change.
COPY --chmod=644 --from=build /out/shell/wasm32-unknown-unknown/wasm/psh_wasm.wasm /psh.wasm
COPY --chmod=644 --from=build /psh/js/psh.mjs /psh/NOTICE /psh/LICENSE-MIT /psh/LICENSE-APACHE /THIRD-PARTY /
