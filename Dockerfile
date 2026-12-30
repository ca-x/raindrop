# syntax=docker/dockerfile:1.7

FROM node:26.4.0-bookworm-slim AS web-builder

WORKDIR /src/web
ENV NPM_CONFIG_REGISTRY=https://registry.npmjs.org/ \
    NPM_CONFIG_REPLACE_REGISTRY_HOST=always
COPY web/package.json web/package-lock.json ./
RUN npm install --global npm@12.0.1 --ignore-scripts
RUN --mount=type=cache,target=/root/.npm,sharing=locked \
    npm ci --ignore-scripts
COPY web/ ./
RUN npm run build

FROM rust:1.94.0-bookworm AS rust-builder

WORKDIR /src
ENV RUSTUP_TOOLCHAIN=1.94.0
ARG RAINDROP_REQUIRE_OFFICIAL_PLUGIN_SIGNATURE=0
ARG RAINDROP_OFFICIAL_PLUGIN_SIGNING_KEY_ID
ARG RAINDROP_SIGNING_CACHE_EPOCH=development
COPY . ./
COPY --from=web-builder /src/web/dist /src/web/dist
RUN --mount=type=secret,id=raindrop_official_plugin_signing_seed \
    --mount=type=cache,target=/usr/local/cargo/registry,sharing=locked \
    --mount=type=cache,target=/usr/local/cargo/git,sharing=locked \
    --mount=type=cache,target=/src/target,sharing=locked \
    test -n "$RAINDROP_SIGNING_CACHE_EPOCH" && \
    if [ "$RAINDROP_REQUIRE_OFFICIAL_PLUGIN_SIGNATURE" = "1" ]; then \
      test "$RAINDROP_OFFICIAL_PLUGIN_SIGNING_KEY_ID" = "raindrop-release-2026" && \
      test -s /run/secrets/raindrop_official_plugin_signing_seed && \
      export RAINDROP_REQUIRE_OFFICIAL_PLUGIN_SIGNATURE=1 && \
      export RAINDROP_OFFICIAL_PLUGIN_SIGNING_KEY_ID && \
      export RAINDROP_OFFICIAL_PLUGIN_SIGNING_SEED="$(cat /run/secrets/raindrop_official_plugin_signing_seed)"; \
    elif [ "$RAINDROP_REQUIRE_OFFICIAL_PLUGIN_SIGNATURE" = "0" ]; then \
      unset RAINDROP_REQUIRE_OFFICIAL_PLUGIN_SIGNATURE \
            RAINDROP_OFFICIAL_PLUGIN_SIGNING_KEY_ID \
            RAINDROP_OFFICIAL_PLUGIN_SIGNING_SEED; \
    else \
      exit 1; \
    fi && \
    cargo build --release --locked && \
    cp target/release/raindrop /tmp/raindrop

# Resolve the hash-pinned wheel for the target architecture. Only native assets
# and their original notices are shipped; models are managed separately in /data.
FROM python:3.12-slim-bookworm AS neutts-runtime
RUN apt-get update && apt-get install --yes --no-install-recommends libstdc++6 && rm -rf /var/lib/apt/lists/*
COPY docs/neutts-runtime.txt /tmp/neutts-runtime.txt
RUN python -m pip install --target /wheel --no-cache-dir --no-deps \
      --only-binary=:all: --require-hashes -r /tmp/neutts-runtime.txt && \
    python -c 'import ctypes; ctypes.CDLL("/wheel/neutts/libneutts.so")'

FROM debian:bookworm-slim AS runtime

ARG VERSION=dev
ARG BUILD_TIME=unknown
ARG GIT_COMMIT=unknown

LABEL org.opencontainers.image.title="Raindrop" \
      org.opencontainers.image.description="A self-hosted, multi-user RSS reader" \
      org.opencontainers.image.source="https://github.com/ca-x/raindrop" \
      org.opencontainers.image.licenses="MIT AND LicenseRef-NeuTTS-1.1" \
      org.opencontainers.image.version="${VERSION}" \
      org.opencontainers.image.created="${BUILD_TIME}" \
      org.opencontainers.image.revision="${GIT_COMMIT}"

RUN apt-get update && \
    apt-get install --yes --no-install-recommends ca-certificates curl libstdc++6 && \
    rm -rf /var/lib/apt/lists/* && \
    groupadd --gid 10001 raindrop && \
    useradd --uid 10001 --gid 10001 --no-create-home \
      --home-dir /nonexistent --shell /usr/sbin/nologin raindrop && \
    install -d -o 10001 -g 10001 -m 0700 /data

COPY --from=rust-builder --chown=10001:10001 /tmp/raindrop /usr/local/bin/raindrop
COPY vendor/THIRD_PARTY_NOTICES /usr/share/licenses/raindrop/THIRD_PARTY_NOTICES

COPY --from=neutts-runtime /wheel/neutts/libneutts.so /opt/neutts/libneutts.so
COPY --from=neutts-runtime /wheel/neutts/neutts-data/ /opt/neutts/neutts-data/
COPY --from=neutts-runtime /wheel/neutts/voices/ /opt/neutts/voices/
COPY --from=neutts-runtime /wheel/neutts-2.0.1.dist-info/licenses/ /usr/share/licenses/neutts/
ENV RAINDROP_NEUTTS_RUNTIME=/opt/neutts \
    RAINDROP_DATA_DIR=/data \
    RAINDROP_BIND=0.0.0.0:8080

WORKDIR /
VOLUME ["/data"]
EXPOSE 8080
STOPSIGNAL SIGTERM
USER 10001:10001
RUN test -s /usr/share/licenses/neutts/LICENSE && \
    test -s /opt/neutts/voices/mei.mtv && \
    test -d /opt/neutts/neutts-data && \
    ldd /opt/neutts/libneutts.so > /tmp/linked && \
    ! grep -q 'not found' /tmp/linked && rm /tmp/linked
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["curl", "--fail", "--silent", "--show-error", "http://127.0.0.1:8080/api/v1/health/live"]
ENTRYPOINT ["/usr/local/bin/raindrop"]
