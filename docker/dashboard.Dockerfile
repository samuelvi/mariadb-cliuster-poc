FROM node:20.18.0-slim
WORKDIR /app
# Note: No COPY commands. Code is mounted via docker-compose.
EXPOSE 5173
