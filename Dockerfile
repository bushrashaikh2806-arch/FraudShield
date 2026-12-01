
FROM node:24-bookworm

WORKDIR /app

# Install Python and required system tools
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    python3-venv \
    python3-pip \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

# Install Node dependencies
COPY package*.json ./
RUN npm ci

# Copy project files
COPY . .

# Build frontend
RUN npm run build

# Create Python environment and install ML dependencies
RUN python3 -m venv /app/backend/.venv \
    && /app/backend/.venv/bin/pip install --no-cache-dir --upgrade pip \
    && /app/backend/.venv/bin/pip install --no-cache-dir -r backend/requirements.txt

ENV NODE_ENV=production
ENV PYTHONUNBUFFERED=1

# Start Node server; it launches FastAPI automatically
CMD ["npm", "run", "start"]
