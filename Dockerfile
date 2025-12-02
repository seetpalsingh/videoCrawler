FROM node:20-alpine

# Install CA certificates and OpenSSL for HTTPS requests
RUN apk add --no-cache \
    ca-certificates \
    openssl \
    && update-ca-certificates

WORKDIR /app

# Install dependencies first (better caching)
COPY package*.json ./

# Install dependencies based on NODE_ENV
# For development, install all dependencies including devDependencies (nodemon)
# For production, install only production dependencies
ARG NODE_ENV=production
RUN if [ "$NODE_ENV" = "development" ]; then \
      npm install; \
    else \
      npm install --omit=dev; \
    fi

# Copy source code
COPY . .

# Make startup script executable
RUN chmod +x docker-start.sh

EXPOSE 3000

CMD ["/bin/sh", "/app/docker-start.sh"]
