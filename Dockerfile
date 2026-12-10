# Huishoudboekje as a container (browser version with database).
FROM node:24-alpine
WORKDIR /app
COPY server.js ./
COPY public ./public
ENV NODE_ENV=production PORT=8765 HOST=0.0.0.0 DATA_DIR=/data NODE_NO_WARNINGS=1
VOLUME /data
EXPOSE 8765
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:8765/health || exit 1
USER node
CMD ["node", "server.js"]
