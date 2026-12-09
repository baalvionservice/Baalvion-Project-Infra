# Pinned build environment for the BAAL vesting program. The base image is pinned by digest, the Rust
# toolchain by rust-toolchain.toml and the Solana toolchain by version. A second builder on a different
# machine or operating system builds the same commit here and must obtain the same SHA-256.
FROM ubuntu@sha256:534baea6a22c03a63003dbc8dbe78fe34bc0d7e595d9a9dc9834884ff530eb55
ENV DEBIAN_FRONTEND=noninteractive \
    RUSTUP_HOME=/opt/rustup CARGO_HOME=/opt/cargo \
    PATH=/opt/cargo/bin:/root/.local/share/solana/install/active_release/bin:$PATH
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates build-essential pkg-config libssl-dev libudev-dev bzip2 git python3 \
    && rm -rf /var/lib/apt/lists/*
RUN curl -sSf https://sh.rustup.rs | sh -s -- -y --default-toolchain none --profile minimal
ARG SOLANA_VERSION=v4.3.0
RUN sh -c "$(curl -sSfL https://release.anza.xyz/${SOLANA_VERSION}/install)"
WORKDIR /work
COPY build-inside.sh /usr/local/bin/build-inside.sh
ENTRYPOINT ["sh", "/usr/local/bin/build-inside.sh"]
