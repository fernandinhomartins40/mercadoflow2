# Motor (Rust). A primeira compilação leva uns 15 minutos; depois sai do cache.
FROM rust:1-bookworm AS motor
WORKDIR /motor
# Dependências primeiro: mudar só o src/ não recompila tudo.
COPY motor/Cargo.toml motor/Cargo.lock ./
RUN mkdir src && echo 'fn main() {}' > src/main.rs && cargo build --release --locked && rm -rf src
COPY motor/src ./src
RUN touch src/main.rs && cargo build --release --locked

# Mesma base Debian do motor, para a glibc bater. Sem navegador e sem pacotes de npm.
FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=motor /motor/target/release/mercadoflow-whatsapp ./mercadoflow-whatsapp
COPY package.json ./
COPY src ./src
# O volume nasce com o dono certo: o serviço não roda como root.
RUN mkdir /data && chown node:node /data && chmod 700 /data
ENV NODE_ENV=production WHATSAPP_DATA_DIR=/data
USER node
EXPOSE 8090
CMD ["node", "src/server.js"]
