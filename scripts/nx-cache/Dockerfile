# Caddy with the two plugins the Nx cache needs: Porkbun, to prove nx.maester.tv for its
# certificate over DNS, so no port 80 or 443 is forwarded; and WebDAV, which writes a PUT's
# body to disk. Built on Balerion itself, which is x86_64.
FROM caddy:2.11.9-builder AS build
RUN xcaddy build \
  --with github.com/caddy-dns/porkbun@v0.3.1 \
  --with github.com/mholt/caddy-webdav@v0.0.0-20260127042217-fa2f366b0d75

FROM caddy:2.11.9-alpine
COPY --from=build /usr/bin/caddy /usr/bin/caddy
COPY Caddyfile /etc/caddy/Caddyfile
