# Stage 1: Build the Angular application using Node.js 22
FROM node:22-alpine AS builder

WORKDIR /app

# Copy package manifests first to leverage Docker layer caching
COPY package.json package-lock.json ./

# Install exact dependencies from package-lock.json
RUN npm ci

# Copy application source and configuration
COPY . .

# Build the Angular app using the production configuration
RUN npm run build -- --configuration production

# Stage 2: Serve static files with lightweight Nginx
FROM nginx:alpine

# Remove default Nginx static files
RUN rm -rf /usr/share/nginx/html/*

# Copy custom Nginx configuration supporting Angular client-side routing
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy compiled Angular browser bundle from builder stage
COPY --from=builder /app/dist/app-platform-console/browser /usr/share/nginx/html

# Expose HTTP port
EXPOSE 80

# Run Nginx in the foreground
CMD ["nginx", "-g", "daemon off;"]
